<?php

declare(strict_types=1);

namespace APP\plugins\generic\vzAuth;

use APP\core\Application;
use APP\facades\Repo;
use APP\template\TemplateManager;
use PKP\core\PKPApplication;
use PKP\plugins\GenericPlugin;
use PKP\plugins\Hook;
use PKP\security\Validation;
use VzJournal\Serverless\CloudflareBindingsClient;

/**
 * VZ Ecosystem Single Sign-On (Edge OIDC PKCE + Hyperdrive User Provisioning)
 * and Cloudflare Turnstile Plugin for OJS 3.6.
 */
class VzAuthPlugin extends GenericPlugin
{
    private const DEFAULT_TURNSTILE_SITE_KEY = '0x4AAAAAAGWaOorjmzmCqhEP';

    public function isSitePlugin(): bool
    {
        return true;
    }

    public function getEnabled($contextId = null): bool
    {
        $disabledEnv = strtolower(trim((string) (getenv('VZ_SSO_DISABLED') ?: 'false')));
        if (in_array($disabledEnv, ['1', 'true', 'yes', 'on'], true)) {
            return false;
        }

        $savedSetting = $this->getSetting(PKPApplication::SITE_CONTEXT_ID, 'enabled');
        if ($savedSetting === false || $savedSetting === '0' || $savedSetting === 0) {
            return false;
        }

        return $this->getClientId() !== '';
    }

    public function register($category, $path, $mainContextId = null): bool
    {
        $success = parent::register($category, $path, $mainContextId);
        if ($success && $this->getEnabled($mainContextId)) {
            Hook::add('TemplateManager::display', [$this, 'injectSsoAndTurnstile']);
            Hook::add('Templates::User::Register::BeforeForm', [$this, 'renderRegisterSsoBanner']);
            Hook::add('LoadHandler', [$this, 'routeSsoEndpoints']);
        }
        return $success;
    }

    public function getDisplayName(): string
    {
        return 'VZ Ecosystem SSO (accounts.vz.gay OIDC PKCE) & Turnstile';
    }

    public function getDescription(): string
    {
        return 'Provides 1-click OIDC PKCE sign-in via Akun VZ, automatic OJS account provisioning, and Cloudflare Turnstile verification.';
    }

    private function getClientId(): string
    {
        return trim((string) (getenv('VZ_OIDC_CLIENT_ID') ?: getenv('AUTH0_CLIENT_ID') ?: 'vzjournal'));
    }

    private function getButtonLabel(): string
    {
        return trim((string) (getenv('AUTH0_BUTTON_LABEL') ?: 'Masuk dengan Akun VZ'));
    }

    private function getTurnstileSiteKey(): string
    {
        $raw = trim((string) (getenv('TURNSTILE_SITE_KEY') ?: self::DEFAULT_TURNSTILE_SITE_KEY));
        return $raw !== '' ? $raw : self::DEFAULT_TURNSTILE_SITE_KEY;
    }

    /**
     * Resolves the shared HMAC secret matching TypeScript `getSharedSsoSigningSecret()` byte-for-byte.
     */
    private function getSigningSecret(): string
    {
        foreach (['SESSION_SECRET', 'OJS_APP_KEY', 'OJS_SALT', 'INTERNAL_RPC_SECRET'] as $envName) {
            $raw = trim((string) (getenv($envName) ?: ''));
            if ($raw !== '') {
                return $raw;
            }
        }
        return 'vzjournal-ephemeral-session-key';
    }

    /**
     * @return array<string, mixed>|null
     */
    private function verifySignedHandoffTicket(string $ticket): ?array
    {
        $parts = explode('.', $ticket, 2);
        if (count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') {
            return null;
        }
        [$dataB64, $sigB64] = $parts;
        $expectedSig = rtrim(
            strtr(base64_encode(hash_hmac('sha256', $dataB64, $this->getSigningSecret(), true)), '+/', '-_'),
            '='
        );
        if (!hash_equals($expectedSig, $sigB64)) {
            return null;
        }
        $padded = strtr($dataB64, '-_', '+/') . str_repeat('=', (4 - strlen($dataB64) % 4) % 4);
        $raw = base64_decode($padded, true);
        if ($raw === false) {
            return null;
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            return null;
        }
        $exp = (int) ($data['exp'] ?? 0);
        if ($exp <= 0 || $exp < (time() - 5)) {
            return null;
        }
        if (empty($data['jti']) || !is_string($data['jti']) || empty($data['userId'])) {
            return null;
        }
        return $data;
    }

    private function sanitizeRelativePath(string $raw, string $fallback = '/index/id/submissions'): string
    {
        $trimmed = trim($raw);
        if ($trimmed === '' || !str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//') || str_starts_with($trimmed, '/\\')) {
            return $fallback;
        }
        return $trimmed;
    }

    private function getActiveBaseUrl(): string
    {
        $forwardedHost = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '')));
        $cleanHost = preg_replace('/:\d+$/', '', $forwardedHost) ?: '';
        if (
            $cleanHost !== '' &&
            (str_ends_with($cleanHost, '.vz.gay') || str_ends_with($cleanHost, '.imy.li') || $cleanHost === 'localhost' || $cleanHost === '127.0.0.1')
        ) {
            return 'https://' . $cleanHost;
        }
        return rtrim(Application::get()->getRequest()->getBaseUrl(), '/');
    }

    /**
     * Renders instant Akun VZ signup/login card above the OJS registration form.
     *
     * @param array<int, mixed> $args
     */
    public function renderRegisterSsoBanner(string $hookName, array $args): bool
    {
        if ($this->getClientId() === '') {
            return false;
        }

        $output = &$args[2];
        $ssoStartUrl = htmlspecialchars(
            $this->getActiveBaseUrl() . '/auth/login',
            ENT_QUOTES,
            'UTF-8'
        );

        $output .= <<<HTML
<div class="vz-sso-box" style="margin:0 0 1.5rem;padding:1.1rem;border:1px solid var(--vz-border,#E2E8F0);border-radius:0.75rem;background:var(--vz-surface,#FFFFFF);">
    <a href="{$ssoStartUrl}" rel="nofollow" class="vz-btn-primary" style="width:100%;padding:0.7rem 1rem;font-size:0.88rem;display:flex;justify-content:center;align-items:center;gap:0.5rem;">
        <span>Daftar &amp; Masuk Instan dengan Akun VZ</span>
    </a>
    <p style="margin:0.55rem 0 0;font-size:0.75rem;color:var(--vz-text-muted,#64748B);text-align:center;">
        Buat akun penulis &amp; pembaca OJS otomatis memakai Akun VZ tanpa mengisi formulir panjang.
    </p>
</div>
HTML;
        return false;
    }

    /**
     * Injects Akun VZ SSO banner + Cloudflare Turnstile widgets onto OJS login, registration, and password reset forms.
     *
     * @param array<int, mixed> $args
     */
    public function injectSsoAndTurnstile(string $hookName, array $args): bool
    {
        /** @var TemplateManager|null $templateMgr */
        $templateMgr = $args[0] ?? null;
        $template = (string) ($args[1] ?? '');

        if (!$templateMgr) {
            return false;
        }

        if (str_contains($template, 'frontend/pages/userLogin.tpl') && $this->getClientId() !== '') {
            $baseUrl = $this->getActiveBaseUrl();
            $redirectStartUrl = htmlspecialchars($baseUrl . '/auth/login', ENT_QUOTES, 'UTF-8');
            $setupPasswordUrl = htmlspecialchars($baseUrl . '/auth/login?intent=setup-password', ENT_QUOTES, 'UTF-8');
            $label = htmlspecialchars($this->getButtonLabel(), ENT_QUOTES, 'UTF-8');

            $buttonHtml = <<<HTML
<div class="vz-sso-box" style="margin:0 0 1.5rem;padding:1.1rem;border:1px solid var(--vz-border,#E2E8F0);border-radius:0.75rem;background:var(--vz-surface,#FFFFFF);">
    <a href="{$redirectStartUrl}" rel="nofollow" class="vz-btn-primary" style="width:100%;padding:0.7rem 1rem;font-size:0.88rem;display:flex;justify-content:center;align-items:center;gap:0.5rem;">
        <span>{$label}</span>
    </a>
    <p style="margin:0.55rem 0 0;font-size:0.75rem;color:var(--vz-text-muted,#64748B);text-align:center;">
        Single Sign-On Ekosistem vz.gay (Penulis, Mitra Bestari, &amp; Pembaca)
    </p>
    <p style="margin:0.35rem 0 0;font-size:0.74rem;text-align:center;">
        <a href="{$setupPasswordUrl}" rel="nofollow" style="color:var(--vz-accent,#0B57D0);text-decoration:underline;">Buat / perbarui kata sandi OJS via Akun VZ</a>
    </p>
</div>
HTML;
            $existingMsg = (string) $templateMgr->getTemplateVars('loginMessage');
            $templateMgr->assign('loginMessage', $buttonHtml . $existingMsg);
        }

        $turnstileAction = null;
        $formId = '';
        if (str_contains($template, 'frontend/pages/userLogin.tpl')) {
            $turnstileAction = 'ojs_login';
            $formId = 'login';
        } elseif (str_contains($template, 'frontend/pages/userRegister.tpl')) {
            $turnstileAction = 'ojs_register';
            $formId = 'register';
        } elseif (str_contains($template, 'frontend/pages/userLostPassword.tpl')) {
            $turnstileAction = 'ojs_lost_password';
            $formId = 'lostPasswordForm';
        }

        if ($turnstileAction !== null) {
            $siteKeyJson = json_encode($this->getTurnstileSiteKey());
            $actionJson = json_encode($turnstileAction);
            $formIdJson = json_encode($formId);

            $templateMgr->addHeader(
                'vzTurnstileScript',
                '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>'
            );

            $mountScript = <<<HTML
<script>
(function(){
  document.addEventListener('DOMContentLoaded', function(){
    var form = document.getElementById({$formIdJson}) || document.querySelector('form.cmp_form');
    if (!form || form.querySelector('.cf-turnstile')) return;
    var el = document.createElement('div');
    el.className = 'cf-turnstile';
    el.setAttribute('data-sitekey', {$siteKeyJson});
    el.setAttribute('data-action', {$actionJson});
    el.style.margin = '1rem 0';
    var buttons = form.querySelector('.buttons') || form.querySelector('button[type="submit"]');
    if (buttons && buttons.parentNode) {
      buttons.parentNode.insertBefore(el, buttons);
    } else {
      form.appendChild(el);
    }
    if (window.turnstile && typeof window.turnstile.render === 'function') {
      try { window.turnstile.render(el); } catch (e) {}
    }
  });
})();
</script>
HTML;
            $templateMgr->addHeader('vzTurnstileMount', $mountScript);
        }

        return false;
    }

    /**
     * Handles `/vzauth/start`, `/vzauth/handoff`, and `/vzauth/callback`.
     *
     * @param array<int, mixed> $args
     */
    public function routeSsoEndpoints(string $hookName, array $args): bool
    {
        $page = (string) ($args[0] ?? '');
        $op = (string) ($args[1] ?? '');

        if ($page !== 'vzauth') {
            return false;
        }

        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $purpose = strtolower((string) ($_SERVER['HTTP_PURPOSE'] ?? ''));
        $secPurpose = strtolower((string) ($_SERVER['HTTP_SEC_PURPOSE'] ?? ''));
        if (
            $method === 'HEAD' ||
            $purpose === 'prefetch' ||
            str_contains($secPurpose, 'prefetch') ||
            str_contains($secPurpose, 'prerender')
        ) {
            http_response_code(204);
            header('Cache-Control: no-store');
            header('X-Robots-Tag: noindex, nofollow, noarchive');
            exit;
        }

        $baseUrl = $this->getActiveBaseUrl();

        if ($op === 'start' || $op === 'callback') {
            header('Cache-Control: no-store');
            header('X-Robots-Tag: noindex, nofollow, noarchive');
            header('Location: ' . $baseUrl . '/auth/login', true, 302);
            exit;
        }

        if ($op === 'handoff') {
            if (session_status() === PHP_SESSION_NONE) {
                session_name('OJSSID');
                session_start();
            }

            $ticket = trim((string) ($_GET['ticket'] ?? ''));
            $claims = $this->verifySignedHandoffTicket($ticket);
            if (!is_array($claims)) {
                header('Cache-Control: no-store');
                header('X-Robots-Tag: noindex, nofollow, noarchive');
                header('Location: ' . $baseUrl . '/index/id/login?sso_error=invalid_handoff', true, 302);
                exit;
            }

            if (!class_exists(CloudflareBindingsClient::class)) {
                $bindingsPath = dirname(__DIR__, 4) . '/serverless/CloudflareBindingsClient.php';
                if (is_file($bindingsPath)) {
                    require_once $bindingsPath;
                }
            }

            $bindingsClient = new CloudflareBindingsClient();
            $kvKey = 'ojs:handoff:' . (string) $claims['jti'];
            $kvRecord = $bindingsClient->kvGet($kvKey);
            if (!$bindingsClient->isLocal()) {
                if ($kvRecord === null) {
                    header('Cache-Control: no-store');
                    header('X-Robots-Tag: noindex, nofollow, noarchive');
                    header('Location: ' . $baseUrl . '/index/id/login?sso_error=expired_handoff', true, 302);
                    exit;
                }
                $bindingsClient->kvDelete($kvKey);
            } elseif ($kvRecord !== null) {
                $bindingsClient->kvDelete($kvKey);
            }

            $userId = (int) $claims['userId'];
            $user = $userId > 0 ? Repo::user()->get($userId, true) : null;
            if (!$user || $user->getDisabled()) {
                header('Cache-Control: no-store');
                header('X-Robots-Tag: noindex, nofollow, noarchive');
                header('Location: ' . $baseUrl . '/index/id/login?sso_error=account_unavailable', true, 302);
                exit;
            }

            $reason = null;
            Validation::registerUserSession($user, $reason);

            $nextPath = $this->sanitizeRelativePath((string) ($claims['nextUrl'] ?? '/index/id/submissions'));
            header('Cache-Control: no-store');
            header('X-Robots-Tag: noindex, nofollow, noarchive');
            header('Location: ' . $baseUrl . $nextPath, true, 302);
            exit;
        }

        return false;
    }
}
