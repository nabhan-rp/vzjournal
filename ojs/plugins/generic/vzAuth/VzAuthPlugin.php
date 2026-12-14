<?php

declare(strict_types=1);

namespace APP\plugins\generic\vzAuth;

use APP\core\Application;
use APP\facades\Repo;
use APP\template\TemplateManager;
use PKP\plugins\GenericPlugin;
use PKP\plugins\Hook;
use PKP\security\Validation;

/**
 * VZ Ecosystem Single Sign-On (OIDC / OAuth 2.0) Plugin for OJS 3.6.
 *
 * Connects `ojs.journal.vz.gay` to `accounts.vz.gay` (Auth0) and is forward-compatible
 * with ISNU (`*.isnu.me` — Identity: Secure, Native, Universal) via environment variables.
 */
class VzAuthPlugin extends GenericPlugin
{
    public function register($category, $path, $mainContextId = null): bool
    {
        $success = parent::register($category, $path, $mainContextId);
        if ($success && $this->getEnabled($mainContextId)) {
            Hook::add('TemplateManager::display', [$this, 'injectSsoLoginBanner']);
            Hook::add('LoadHandler', [$this, 'routeSsoEndpoints']);
        }
        return $success;
    }

    public function getDisplayName(): string
    {
        return 'VZ Ecosystem SSO (accounts.vz.gay / ISNU OIDC)';
    }

    public function getDescription(): string
    {
        return 'Provides 1-click OAuth2/OIDC sign-in for authors, reviewers, and readers across the vz.gay academic ecosystem.';
    }

    private function getDomain(): string
    {
        $raw = trim((string) (getenv('VZ_ACCOUNTS_ISSUER') ?: getenv('AUTH0_DOMAIN') ?: 'accounts.vz.gay'));
        return preg_replace('#^https?://#i', '', rtrim($raw, '/')) ?: 'accounts.vz.gay';
    }

    private function getClientId(): string
    {
        return trim((string) (getenv('VZ_OIDC_CLIENT_ID') ?: getenv('AUTH0_CLIENT_ID') ?: 'vzjournal'));
    }

    private function getClientSecret(): string
    {
        return trim((string) (getenv('VZ_OIDC_CLIENT_SECRET') ?: getenv('AUTH0_CLIENT_SECRET') ?: ''));
    }

    private function getButtonLabel(): string
    {
        return trim((string) (getenv('AUTH0_BUTTON_LABEL') ?: 'Masuk dengan Akun VZ'));
    }

    /**
     * Injects a clean "Continue with VZ Account" button above the OJS login form.
     *
     * @param array<int, mixed> $args
     */
    public function injectSsoLoginBanner(string $hookName, array $args): bool
    {
        /** @var TemplateManager|null $templateMgr */
        $templateMgr = $args[0] ?? null;
        $template = (string) ($args[1] ?? '');

        if (!$templateMgr || $this->getClientId() === '') {
            return false;
        }

        if (str_contains($template, 'frontend/pages/userLogin.tpl')) {
            $request = Application::get()->getRequest();
            $redirectStartUrl = $request->getBaseUrl() . '/index.php/index/vzauth/start';
            $label = htmlspecialchars($this->getButtonLabel(), ENT_QUOTES, 'UTF-8');

            $buttonHtml = <<<HTML
<div class="vz-sso-box" style="margin:0 0 1.5rem;padding:1.1rem;border:1px solid var(--vz-border,#E2E8F0);border-radius:0.75rem;background:var(--vz-surface,#FFFFFF);">
    <a href="{$redirectStartUrl}" class="vz-btn-primary" style="width:100%;padding:0.7rem 1rem;font-size:0.88rem;display:flex;justify-content:center;align-items:center;gap:0.5rem;">
        <span>{$label}</span>
    </a>
    <p style="margin:0.55rem 0 0;font-size:0.75rem;color:var(--vz-text-muted,#64748B);text-align:center;">
        Single Sign-On Ekosistem vz.gay (Penulis, Mitra Bestari, &amp; Pembaca)
    </p>
</div>
HTML;
            $existingMsg = (string) $templateMgr->getTemplateVars('loginMessage');
            $templateMgr->assign('loginMessage', $buttonHtml . $existingMsg);
        }

        return false;
    }

    /**
     * Handles `/vzauth/start` and `/vzauth/callback` OAuth2 Authorization Code + PKCE flow.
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

        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }

        $request = Application::get()->getRequest();
        $callbackUrl = rtrim($request->getBaseUrl(), '/') . '/auth/callback';
        $domain = $this->getDomain();
        $clientId = $this->getClientId();

        if ($op === 'start') {
            $state = bin2hex(random_bytes(16));
            $verifier = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
            $challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');

            $_SESSION['vzauth_state'] = $state;
            $_SESSION['vzauth_verifier'] = $verifier;

            $authorizeUrl = 'https://' . $domain . '/oauth/authorize?' . http_build_query([
                'response_type' => 'code',
                'client_id' => $clientId,
                'redirect_uri' => $callbackUrl,
                'scope' => 'openid profile email',
                'state' => $state,
                'code_challenge' => $challenge,
                'code_challenge_method' => 'S256',
            ]);

            header('Location: ' . $authorizeUrl, true, 302);
            exit;
        }

        if ($op === 'callback') {
            $expectedState = (string) ($_SESSION['vzauth_state'] ?? '');
            $verifier = (string) ($_SESSION['vzauth_verifier'] ?? '');
            unset($_SESSION['vzauth_state'], $_SESSION['vzauth_verifier']);

            $incomingState = (string) ($_GET['state'] ?? '');
            $code = (string) ($_GET['code'] ?? '');

            if ($expectedState === '' || $code === '' || !hash_equals($expectedState, $incomingState)) {
                header('Location: ' . $request->getBaseUrl() . '/index.php/index/login?sso_error=invalid_state', true, 302);
                exit;
            }

            $exchangeToken = static function (array $payload) use ($domain): ?string {
                $tokenCtx = stream_context_create([
                    'http' => [
                        'method' => 'POST',
                        'header' => "Content-Type: application/x-www-form-urlencoded\r\nAccept: application/json",
                        'content' => http_build_query($payload),
                        'ignore_errors' => true,
                        'timeout' => 15,
                    ],
                ]);
                $raw = @file_get_contents('https://' . $domain . '/oauth/token', false, $tokenCtx);
                return is_string($raw) ? $raw : null;
            };

            $tokenPayload = [
                'grant_type' => 'authorization_code',
                'client_id' => $clientId,
                'code' => $code,
                'redirect_uri' => $callbackUrl,
                'code_verifier' => $verifier,
            ];
            if ($this->getClientSecret() !== '') {
                $tokenPayload['client_secret'] = $this->getClientSecret();
            }

            $tokenRaw = $exchangeToken($tokenPayload);
            $tokenData = is_string($tokenRaw) ? json_decode($tokenRaw, true) : null;
            if (
                isset($tokenPayload['client_secret']) &&
                is_array($tokenData) &&
                empty($tokenData['access_token']) &&
                str_contains((string) ($tokenData['error_description'] ?? ''), 'client_secret_hash is not configured')
            ) {
                unset($tokenPayload['client_secret']);
                $tokenRaw = $exchangeToken($tokenPayload);
                $tokenData = is_string($tokenRaw) ? json_decode($tokenRaw, true) : null;
            }

            $accessToken = is_array($tokenData) ? (string) ($tokenData['access_token'] ?? '') : '';

            if ($accessToken === '') {
                header('Location: ' . $request->getBaseUrl() . '/index.php/index/login?sso_error=token_exchange', true, 302);
                exit;
            }

            $userCtx = stream_context_create([
                'http' => [
                    'method' => 'GET',
                    'header' => "Authorization: Bearer {$accessToken}\r\nAccept: application/json",
                    'timeout' => 15,
                ],
            ]);
            $userRaw = @file_get_contents('https://' . $domain . '/oauth/userinfo', false, $userCtx);
            $profile = is_string($userRaw) ? json_decode($userRaw, true) : null;

            $email = is_array($profile) ? strtolower(trim((string) ($profile['email'] ?? ''))) : '';
            $vzMail = is_array($profile) ? strtolower(trim((string) ($profile['vz_mail'] ?? ''))) : '';
            $preferredUsername = is_array($profile) ? strtolower(trim((string) ($profile['preferred_username'] ?? ''))) : '';
            $emailVerified = is_array($profile) && (bool) ($profile['email_verified'] ?? false);

            if ($email === '' || !$emailVerified) {
                header('Location: ' . $request->getBaseUrl() . '/index.php/index/login?sso_error=unverified_email', true, 302);
                exit;
            }

            $candidateEmails = array_values(array_unique(array_filter([
                $email,
                $vzMail,
                $preferredUsername !== '' ? $preferredUsername . '@vz.gay' : '',
                $preferredUsername !== '' ? $preferredUsername . '@imy.li' : '',
            ])));

            $user = null;
            foreach ($candidateEmails as $candidate) {
                $user = Repo::user()->getByEmail($candidate, true);
                if ($user) {
                    break;
                }
            }
            if (!$user) {
                $baseUsername = preg_replace('/[^a-z0-9_]/', '', strtolower(explode('@', $email)[0])) ?: 'vzauthor';
                $username = substr($baseUsername, 0, 20) . substr(bin2hex(random_bytes(3)), 0, 5);
                $fullName = trim((string) ($profile['name'] ?? $baseUsername));
                $parts = preg_split('/\s+/', $fullName, 2) ?: [$fullName];

                $newUser = Repo::user()->newDataObject();
                $newUser->setUsername($username);
                $newUser->setEmail($email);
                $newUser->setPassword(Validation::encryptCredentials($username, bin2hex(random_bytes(24))));
                $newUser->setGivenName($parts[0] ?: $username, 'id');
                $newUser->setGivenName($parts[0] ?: $username, 'en');
                if (!empty($parts[1])) {
                    $newUser->setFamilyName($parts[1], 'id');
                    $newUser->setFamilyName($parts[1], 'en');
                }
                $newUser->setDateRegistered(\PKP\core\Core::getCurrentDate());
                $newUser->setInlineHelp(true);
                Repo::user()->add($newUser);
                $user = $newUser;
            }

            $reason = null;
            Validation::registerUserSession($user, $reason);
            header('Location: ' . $request->getBaseUrl() . '/index.php/index/submissions', true, 302);
            exit;
        }

        return false;
    }
}
