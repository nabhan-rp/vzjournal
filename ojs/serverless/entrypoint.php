<?php

declare(strict_types=1);

/**
 * VZ Journal Serverless Front Controller for OJS 3.6.0.0 on FrankenPHP.
 *
 * 1. Responds immediately to `/_cf_internal/health` readiness probes (<1ms).
 * 2. Executes queued OJS jobs on `/_cf_internal/run-jobs` triggered by Worker Smart Cron / Queues.
 * 3. Registers `vzr2://` Cloudflare R2 Stream Wrapper & `KvSessionHandler` stateless sessions.
 * 4. Mirrors newly uploaded `/public/*` assets to Cloudflare R2 (`public/*`) on shutdown.
 * 5. Dispatches standard web & REST API requests into OJS `index.php` with `PATH_INFO` support.
 */

require_once __DIR__ . '/CloudflareBindingsClient.php';
require_once __DIR__ . '/KvSessionHandler.php';
require_once __DIR__ . '/R2StreamWrapper.php';
require_once __DIR__ . '/ConfigGenerator.php';

use VzJournal\Serverless\CloudflareBindingsClient;
use VzJournal\Serverless\ConfigGenerator;
use VzJournal\Serverless\KvSessionHandler;
use VzJournal\Serverless\R2StreamWrapper;

$requestUri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
$requestPath = (string) (parse_url($requestUri, PHP_URL_PATH) ?: '/');

// 1. Fast Container Readiness Probe
if ($requestPath === '/_cf_internal/health') {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => true,
        'service' => 'vzjournal-ojs-container',
        'php' => PHP_VERSION,
        'ojs' => '3.6.0.0',
    ]);
    exit;
}

$ojsRoot = dirname(__DIR__);
$bindingsClient = new CloudflareBindingsClient();
R2StreamWrapper::register($bindingsClient);
ConfigGenerator::ensureConfigFile($ojsRoot);

// 2. Internal Background Job Runner invoked by Cloudflare Smart Cron / Queues
if ($requestPath === '/_cf_internal/run-jobs') {
    $expectedSecret = (string) (getenv('CF_INTERNAL_SECRET') ?: '');
    $providedSecret = (string) ($_SERVER['HTTP_X_CF_INTERNAL_SECRET'] ?? '');
    if ($expectedSecret === '' || !hash_equals($expectedSecret, $providedSecret)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Forbidden internal endpoint']);
        exit;
    }

    $jobsTool = $ojsRoot . '/lib/pkp/tools/jobs.php';
    $output = [];
    $exitCode = 0;
    if (is_file($jobsTool)) {
        exec('php ' . escapeshellarg($jobsTool) . ' run --once 2>&1', $output, $exitCode);
    }

    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => $exitCode === 0,
        'exitCode' => $exitCode,
        'output' => implode("\n", array_slice($output, -20)),
    ]);
    exit;
}

// 3. Register Stateless KV Session Handler when running inside Cloudflare Container
if (!$bindingsClient->isLocal() && session_status() === PHP_SESSION_NONE) {
    session_set_save_handler(new KvSessionHandler($bindingsClient, 7 * 86400), true);
}

// 4. Mirror newly written public uploads (journal covers, issue covers, custom CSS) to R2 `public/*`
if (!$bindingsClient->isLocal() && in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['POST', 'PUT'], true)) {
    $bootTimestamp = time() - 2;
    register_shutdown_function(static function () use ($ojsRoot, $bindingsClient, $bootTimestamp): void {
        $publicDir = $ojsRoot . '/public';
        if (!is_dir($publicDir)) {
            return;
        }
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($publicDir, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($iterator as $fileInfo) {
            if (!$fileInfo instanceof SplFileInfo || !$fileInfo->isFile()) {
                continue;
            }
            if ($fileInfo->getMTime() < $bootTimestamp) {
                continue;
            }
            $relativePath = ltrim(substr($fileInfo->getPathname(), strlen($publicDir)), '/\\');
            if ($relativePath === '' || str_starts_with($relativePath, '.')) {
                continue;
            }
            $contents = @file_get_contents($fileInfo->getPathname());
            if ($contents !== false) {
                $mime = mime_content_type($fileInfo->getPathname()) ?: 'application/octet-stream';
                try {
                    $bindingsClient->r2Put('public/' . str_replace('\\', '/', $relativePath), $contents, $mime);
                } catch (\Throwable) {
                    // Best-effort sync on shutdown
                }
            }
        }
    });
}

// Helper: open direct mysqli connection to the OJS database when credentials are present
$vzjournalOpenMysqli = static function (): ?\mysqli {
    if (!function_exists('mysqli_init')) {
        return null;
    }

    $dbHost = trim((string) (getenv('OJS_DB_HOST') ?: ''));
    $dbPort = (int) (getenv('OJS_DB_PORT') ?: '3306');
    $dbName = trim((string) (getenv('OJS_DB_NAME') ?: ''));
    $dbUser = trim((string) (getenv('OJS_DB_USER') ?: ''));
    $dbPass = trim((string) (getenv('OJS_DB_PASSWORD') ?: ''));
    $dbSsl = in_array(strtolower(trim((string) (getenv('OJS_DB_SSL') ?: 'false'))), ['1', 'true', 'on', 'yes'], true);

    if ($dbHost === '' || $dbName === '' || $dbUser === '') {
        return null;
    }

    $mysqli = mysqli_init();
    if (!$mysqli instanceof \mysqli) {
        return null;
    }

    $mysqli->options(MYSQLI_OPT_CONNECT_TIMEOUT, 8);
    $flags = 0;
    if ($dbSsl) {
        $mysqli->ssl_set(null, null, '/etc/ssl/certs/ca-certificates.crt', null, null);
        $flags = MYSQLI_CLIENT_SSL | MYSQLI_CLIENT_SSL_DONT_VERIFY_SERVER_CERT;
    }

    if (!@$mysqli->real_connect($dbHost, $dbUser, $dbPass, $dbName, $dbPort > 0 ? $dbPort : 3306, null, $flags)) {
        @$mysqli->close();
        return null;
    }

    return $mysqli;
};

// 4b. Protect OJS initial web installation POST & auto-clean partial tables from interrupted runs
$ojsInstalledOff = in_array(strtolower(trim((string) (getenv('OJS_INSTALLED') ?: 'On'))), ['0', 'false', 'off', 'no'], true);
if ($ojsInstalledOff && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && str_ends_with($requestPath, '/install/install')) {
    ignore_user_abort(true);
    @set_time_limit(600);

    try {
        $mysqli = $vzjournalOpenMysqli();
        if ($mysqli instanceof \mysqli) {
            $tables = [];
            $res = @$mysqli->query('SHOW TABLES');
            if ($res instanceof \mysqli_result) {
                while ($row = $res->fetch_row()) {
                    if (isset($row[0]) && is_string($row[0]) && $row[0] !== '') {
                        $tables[] = $row[0];
                    }
                }
                $res->free();
            }

            if ($tables !== []) {
                $installDone = false;
                if (in_array('versions', $tables, true)) {
                    $vRes = @$mysqli->query("SELECT COUNT(*) AS c FROM `versions` WHERE `product` = 'ojs2' AND `current` = 1");
                    if ($vRes instanceof \mysqli_result) {
                        $vRow = $vRes->fetch_row();
                        $installDone = isset($vRow[0]) && ((int) $vRow[0]) >= 1;
                        $vRes->free();
                    }
                }

                if (!$installDone) {
                    @$mysqli->query('SET FOREIGN_KEY_CHECKS = 0');
                    foreach ($tables as $tbl) {
                        $safeTbl = str_replace('`', '``', $tbl);
                        @$mysqli->query("DROP TABLE IF EXISTS `{$safeTbl}`");
                    }
                    @$mysqli->query('SET FOREIGN_KEY_CHECKS = 1');
                    error_log('[vzjournal-install] Dropped ' . count($tables) . ' leftover partial tables before clean reinstall.');
                }
            }
            @$mysqli->close();
        }
    } catch (\Throwable $cleanupErr) {
        error_log('[vzjournal-install] Partial-table check warning: ' . $cleanupErr->getMessage());
    }
}

// 4c. Auto-register & enable built-in `vzAuth` SSO/Turnstile plugin once per container boot
$vzAuthBootMarker = '/tmp/.vzauth_bootstrapped';
$vzAuthDir = $ojsRoot . '/plugins/generic/vzAuth';
$vzSsoDisabled = in_array(strtolower(trim((string) (getenv('VZ_SSO_DISABLED') ?: 'false'))), ['1', 'true', 'on', 'yes'], true);
if (
    !$ojsInstalledOff &&
    !$vzSsoDisabled &&
    !is_file($vzAuthBootMarker) &&
    is_dir($vzAuthDir) &&
    is_file($ojsRoot . '/lib/pkp/includes/bootstrap.php')
) {
    try {
        $mysqli = $vzjournalOpenMysqli();
        if ($mysqli instanceof \mysqli) {
            $versionsTable = @$mysqli->query("SHOW TABLES LIKE 'versions'");
            $hasVersionsTbl = $versionsTable instanceof \mysqli_result && $versionsTable->num_rows > 0;
            if ($versionsTable instanceof \mysqli_result) {
                $versionsTable->free();
            }

            $settingsTable = @$mysqli->query("SHOW TABLES LIKE 'plugin_settings'");
            $hasSettingsTbl = $settingsTable instanceof \mysqli_result && $settingsTable->num_rows > 0;
            if ($settingsTable instanceof \mysqli_result) {
                $settingsTable->free();
            }

            if ($hasVersionsTbl && $hasSettingsTbl) {
                $vCheck = @$mysqli->query(
                    "SELECT 1 FROM `versions` WHERE `product_type` = 'plugins.generic' AND `product` = 'vzAuth' AND `current` = 1 LIMIT 1"
                );
                $hasVersion = $vCheck instanceof \mysqli_result && $vCheck->num_rows > 0;
                if ($vCheck instanceof \mysqli_result) {
                    $vCheck->free();
                }

                $sCheck = @$mysqli->query(
                    "SELECT `setting_value` FROM `plugin_settings` WHERE `plugin_name` = 'vzauthplugin' AND `setting_name` = 'enabled' LIMIT 1"
                );
                $hasEnabledSetting = $sCheck instanceof \mysqli_result && $sCheck->num_rows > 0;
                if ($sCheck instanceof \mysqli_result) {
                    $sCheck->free();
                }

                @$mysqli->close();

                if ($hasVersion && $hasEnabledSetting) {
                    @touch($vzAuthBootMarker);
                } else {
                    $prevCwd = getcwd();
                    chdir($ojsRoot);

                    $vCode = 0;
                    if (!$hasVersion && is_file($ojsRoot . '/lib/pkp/tools/installPluginVersion.php')) {
                        $vOut = [];
                        exec(
                            'php ' . escapeshellarg($ojsRoot . '/lib/pkp/tools/installPluginVersion.php') .
                            ' ' . escapeshellarg($vzAuthDir . '/version.xml') . ' 2>&1',
                            $vOut,
                            $vCode
                        );
                        if ($vCode !== 0) {
                            error_log('[vzjournal-vzauth] installPluginVersion warning: ' . implode(' | ', array_slice($vOut, -5)));
                        }
                    }

                    $eCode = 0;
                    if (!$hasEnabledSetting && is_file(__DIR__ . '/ensure-vzauth.php')) {
                        $eOut = [];
                        exec('php ' . escapeshellarg(__DIR__ . '/ensure-vzauth.php') . ' 2>&1', $eOut, $eCode);
                        if ($eCode !== 0) {
                            error_log('[vzjournal-vzauth] ensure-vzauth warning: ' . implode(' | ', array_slice($eOut, -5)));
                        }
                    }

                    foreach (['fc-pluginSettings-*', 'fc-versions-*'] as $pattern) {
                        foreach (glob($ojsRoot . '/cache/' . $pattern) ?: [] as $cacheFile) {
                            @unlink($cacheFile);
                        }
                    }

                    if ($prevCwd !== false) {
                        chdir($prevCwd);
                    }

                    if ($vCode === 0 && $eCode === 0) {
                        @touch($vzAuthBootMarker);
                    }
                }
            } else {
                @$mysqli->close();
            }
        }
    } catch (\Throwable $vzAuthErr) {
        error_log('[vzjournal-vzauth] Bootstrap warning: ' . $vzAuthErr->getMessage());
    }
}

// 5. Normalize proxy headers & RESTful `PATH_INFO` expected by OJS `PKPRequest`
$_SERVER['HTTPS'] = 'on';
$_SERVER['SERVER_PORT'] = '443';
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['SCRIPT_FILENAME'] = $ojsRoot . '/index.php';

if ($requestPath !== '/' && $requestPath !== '/index.php') {
    $cleanPath = str_starts_with($requestPath, '/index.php/')
        ? substr($requestPath, strlen('/index.php'))
        : $requestPath;
    $_SERVER['PATH_INFO'] = $cleanPath;
}

chdir($ojsRoot);

// Graceful diagnostic screen if OJS git submodules (`lib/pkp`) haven't been initialized yet
if (!is_file($ojsRoot . '/lib/pkp/includes/bootstrap.php')) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => false,
        'service' => 'ojs.journal.vz.gay',
        'message' => 'OJS 3.6 submodules are not initialized yet. Run `npm run ojs:submodules` before building the container image.',
    ]);
    exit;
}

$isSetupOrDebug = in_array(strtolower(trim((string) (getenv('OJS_INSTALLED') ?: 'On'))), ['0', 'false', 'off', 'no'], true)
    || in_array(strtolower(trim((string) (getenv('OJS_DEBUG') ?: 'Off'))), ['1', 'true', 'on', 'yes'], true);

$reportPhpFailure = static function (string $type, string $message, string $file, int $line, string $trace = '') use ($bindingsClient, $requestPath, $isSetupOrDebug): void {
    $errorData = [
        'type' => $type,
        'errorMessage' => $message,
        'file' => $file,
        'line' => $line,
        'path' => $requestPath,
    ];
    if ($trace !== '') {
        $errorData['trace'] = substr($trace, 0, 1500);
    }
    error_log('[vzjournal-php-error] ' . json_encode($errorData, JSON_UNESCAPED_SLASHES));
    $bindingsClient->logError($errorData);

    if ($isSetupOrDebug && !headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'ok' => false,
            'service' => 'ojs.journal.vz.gay',
            'phpError' => [
                'type' => $type,
                'message' => $message,
                'file' => $file,
                'line' => $line,
            ],
        ], JSON_UNESCAPED_SLASHES);
    }
};

register_shutdown_function(static function () use ($reportPhpFailure): void {
    $last = error_get_last();
    if (!is_array($last)) {
        return;
    }
    $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR];
    if (in_array($last['type'] ?? 0, $fatalTypes, true)) {
        $reportPhpFailure(
            'fatal_' . ($last['type'] ?? 'error'),
            (string) ($last['message'] ?? 'Unknown fatal error'),
            (string) ($last['file'] ?? ''),
            (int) ($last['line'] ?? 0)
        );
    }
});

try {
    require $ojsRoot . '/index.php';
} catch (\Throwable $e) {
    $reportPhpFailure(
        get_class($e),
        $e->getMessage(),
        $e->getFile(),
        $e->getLine(),
        $e->getTraceAsString()
    );
    if (!$isSetupOrDebug && !headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'ok' => false,
            'service' => 'ojs.journal.vz.gay',
            'error' => 'Internal Server Error',
        ]);
    }
}