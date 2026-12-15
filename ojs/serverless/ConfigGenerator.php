<?php

declare(strict_types=1);

namespace VzJournal\Serverless;

/**
 * Dynamically materializes `/app/ojs/config.inc.php` from Cloudflare Container
 * environment variables so credentials are never hardcoded in the Docker image or git.
 */
final class ConfigGenerator
{
    private static function normalizeAppKey(string $raw): string
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return 'base64:' . base64_encode(hash('sha256', 'vzjournal-ephemeral-key', true));
        }
        if (str_starts_with($trimmed, 'base64:')) {
            $decoded = base64_decode(substr($trimmed, 7), true);
            if ($decoded !== false && strlen($decoded) === 32) {
                return $trimmed;
            }
        }
        if (strlen($trimmed) === 32) {
            return 'base64:' . base64_encode($trimmed);
        }
        return 'base64:' . base64_encode(hash('sha256', $trimmed, true));
    }

    public static function ensureConfigFile(string $ojsRoot): void
    {
        $configPath = rtrim($ojsRoot, '/') . '/config.inc.php';
        $installedFlag = strtolower(trim((string) (getenv('OJS_INSTALLED') ?: 'On')));
        $installed = in_array($installedFlag, ['1', 'true', 'on', 'yes'], true) ? 'On' : 'Off';

        $baseUrl = rtrim(trim((string) (getenv('APP_OJS_URL') ?: 'https://ojs.journal.vz.gay')), '/');
        $appKey = self::normalizeAppKey((string) (getenv('OJS_APP_KEY') ?: ''));
        $saltRaw = trim((string) (getenv('OJS_SALT') ?: ''));
        $salt = $saltRaw !== '' ? $saltRaw : hash('sha256', 'vzjournal-default-salt');
        $apiSecretRaw = trim((string) (getenv('OJS_API_KEY_SECRET') ?: ''));
        $apiKeySecret = $apiSecretRaw !== '' ? $apiSecretRaw : hash('sha256', 'vzjournal-api-secret');

        $dbDriver = trim((string) (getenv('OJS_DB_DRIVER') ?: 'mysqli')) ?: 'mysqli';
        $dbHost = trim((string) (getenv('OJS_DB_HOST') ?: '127.0.0.1')) ?: '127.0.0.1';
        $dbPort = trim((string) (getenv('OJS_DB_PORT') ?: '3306')) ?: '3306';
        $dbName = trim((string) (getenv('OJS_DB_NAME') ?: 'vzjournal_ojs')) ?: 'vzjournal_ojs';
        $dbUser = trim((string) (getenv('OJS_DB_USER') ?: 'ojs')) ?: 'ojs';
        $dbPass = str_replace('"', '\"', trim((string) (getenv('OJS_DB_PASSWORD') ?: '')));
        $dbSsl = in_array(strtolower(trim((string) (getenv('OJS_DB_SSL') ?: 'false'))), ['1', 'true', 'on', 'yes'], true) ? 'On' : 'Off';
        $dbCaPath = trim((string) (getenv('OJS_DB_CAPATH') ?: '/etc/ssl/certs/ca-certificates.crt')) ?: '/etc/ssl/certs/ca-certificates.crt';

        $emailEnabled = in_array(strtolower(trim((string) (getenv('OJS_EMAIL_ENABLED') ?: 'false'))), ['1', 'true', 'on', 'yes'], true);
        $emailFrom = trim((string) (getenv('OJS_EMAIL_FROM') ?: 'noreply@imy.li')) ?: 'noreply@imy.li';
        $emailConfigBlock = $emailEnabled
            ? <<<EMAIL
[email]
default = sendmail
sendmail_path = "/usr/local/bin/vz-sendmail -t"
allow_envelope_sender = On
default_envelope_sender = "{$emailFrom}"
force_default_envelope_sender = On
force_dmarc_compliant_from = On
require_validation = Off
validation_timeout = 14
EMAIL
            : <<<EMAIL
[email]
default = log
require_validation = Off
validation_timeout = 14
EMAIL;

        $allowedHosts = json_encode([
            'ojs.journal.vz.gay',
            'ojs.jurnal.vz.gay',
            'journal.vz.gay',
            'jurnal.vz.gay',
            'localhost',
            '127.0.0.1',
        ], JSON_UNESCAPED_SLASHES);

        $ini = <<<INI
; <?php exit; // DO NOT DELETE?>
; Auto-generated at container boot by VzJournal\\Serverless\\ConfigGenerator

[general]
app_key = "{$appKey}"
installed = {$installed}
base_url = "{$baseUrl}"
strict = Off
session_cookie_name = OJSSID
session_lifetime = 7
session_samesite = Lax
time_zone = "Asia/Jakarta"
date_format_short = "Y-m-d"
date_format_long = "F j, Y"
datetime_format_short = "Y-m-d h:i A"
datetime_format_long = "F j, Y - h:i A"
time_format = "h:i A"
allow_url_fopen = Off
restful_urls = On
allowed_hosts = '{$allowedHosts}'
trust_x_forwarded_for = On
show_upgrade_warning = Off
enable_minified = On
enable_beacon = Off
sitewide_privacy_statement = Off
sandbox = Off

[database]
driver = {$dbDriver}
host = "{$dbHost}"
port = {$dbPort}
username = "{$dbUser}"
password = "{$dbPass}"
name = "{$dbName}"
collation = utf8mb4_unicode_ci
secure = {$dbSsl}
capath = "{$dbCaPath}"
verify = Off
debug = Off

[cache]
default = file
path = cache/opcache
web_cache = Off

[i18n]
locale = id
connection_charset = utf8mb4

[files]
files_dir = "vzr2://private"
public_files_dir = public
public_user_dir_size = 10000
umask = 0022

[security]
cipher = aes-256-cbc
cookie_encryption = On
force_ssl = On
force_login_ssl = On
session_check_ip = Off
encryption = sha1
salt = "{$salt}"
api_key_secret = "{$apiKeySecret}"
reset_seconds = 7200
allow_plugin_install = off
filter_galley_html = On

{$emailConfigBlock}

[search]
driver = database
min_word_length = 3
results_per_keyword = 500

[oai]
oai = On
repository_id = ojs.journal.vz.gay
oai_max_records = 100

[interface]
items_per_page = 25
page_links = 10
navigation_menu_max_depth = 2

[captcha]
recaptcha = off
altcha = off
altcha_on_register = off
altcha_on_login = off
altcha_on_lost_password = off
altcha_encrypt_number = 10000

[cli]
tar = /bin/tar

[debug]
show_stacktrace = Off
display_errors = Off
deprecation_warnings = Off

[logs]
log_channel = errorlog
log_level = warning

[queues]
default_connection = "database"
default_queue = "queue"
job_runner = Off
process_jobs_at_task_scheduler = Off
delete_failed_jobs_after = 180

[schedule]
task_runner = Off
scheduled_tasks_report_error_only = On
INI;

        // Only write when absent or changed to keep OPcache file mtime stable
        $existing = is_file($configPath) ? (string) file_get_contents($configPath) : '';
        if ($existing !== $ini) {
            file_put_contents($configPath, $ini);
        }
    }
}
