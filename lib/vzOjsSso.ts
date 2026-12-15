import { timingSafeEquals } from '../cloudflare/security';
import type { HostRouteResolution } from './hostRouter';
import {
  TURNSTILE_SITE_KEY,
  extractClientIp,
  verifyTurnstileToken,
} from './turnstileVerify';
import {
  provisionOrSyncOjsSsoUser,
  updateOjsUserPasswordViaHyperdrive,
} from './vzOjsMySqlProvisioner';
import {
  buildCookieHeader,
  fetchAccountsOidc,
  getOidcClientId,
  getOidcIssuer,
  getOidcScope,
  getSharedSsoSigningSecret,
  isPrefetchOrBotProbe,
  parseCookieHeader,
  randomBase64Url,
  sanitizeReturnTo,
  sha256Base64Url,
  signHmacPayload,
  verifyHmacPayload,
  verifyOidcIdToken,
} from './vzPortalAuth';

const OJS_PKCE_COOKIE = '__vzojs_edge_pkce';
const OJS_PW_SETUP_COOKIE = '__vzojs_pw_setup';
const OJS_PKCE_TTL_SECONDS = 600;
const OJS_HANDOFF_TTL_SECONDS = 90;
const OJS_PW_SETUP_TTL_SECONDS = 900;

interface OjsPkceTx {
  state: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  returnTo: string;
  intent: '' | 'setup-password';
}

interface OjsHandoffTicket {
  jti: string;
  userId: number;
  sub: string;
  nextUrl: string;
  exp: number;
}

interface OjsPasswordSetupSession {
  userId: number;
  sub: string;
  username: string;
  email: string;
  fullName: string;
  isNewUser: boolean;
  returnTo: string;
  csrf: string;
  exp: number;
}

export interface PasswordStrengthResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  level: 'weak' | 'fair' | 'good' | 'strong';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  let raw = 0;
  if (checks.minLength) raw += 1;
  if (checks.hasUpper && checks.hasLower) raw += 1;
  if (checks.hasNumber) raw += 1;
  if (checks.hasSymbol || password.length >= 12) raw += 1;

  const score = Math.min(4, raw) as 0 | 1 | 2 | 3 | 4;
  const level: PasswordStrengthResult['level'] =
    score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong';

  const valid = checks.minLength && (checks.hasLower || checks.hasUpper) && checks.hasNumber;
  return { valid, score, level, checks };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSetupPasswordHtml(params: {
  session: OjsPasswordSetupSession;
  ojsHost: string;
  portalHost: string;
  lang: 'id' | 'en';
  hasTurnstile: boolean;
  siteKey: string;
  errorMessage?: string;
}): string {
  const { session, ojsHost, portalHost, lang, hasTurnstile, siteKey, errorMessage } = params;
  const initials = escapeHtml(
    (session.fullName[0] || session.username[0] || 'V').toUpperCase(),
  );
  const fullNameEsc = escapeHtml(session.fullName || session.username);
  const usernameEsc = escapeHtml(session.username);
  const emailEsc = escapeHtml(session.email);
  const csrfEsc = escapeHtml(session.csrf);
  const returnToEsc = escapeHtml(session.returnTo || '/index/id/submissions');
  const ojsHomeEsc = escapeHtml(`https://${ojsHost}/`);
  const portalUrlEsc = escapeHtml(`https://${portalHost}/`);

  const titleText = lang === 'en' ? 'Create your OJS password' : 'Buat kata sandi OJS Anda';
  const subtitleText = session.isNewUser
    ? lang === 'en'
      ? `Your OJS account (@${session.username}) is ready and linked to Akun VZ. Add an optional password below or skip straight to your workspace.`
      : `Akun OJS Anda (@${session.username}) telah dibuat dan terhubung dengan Akun VZ. Buat kata sandi opsional di bawah ini atau langsung lewati.`
    : lang === 'en'
      ? `Add or update the OJS password for @${session.username}, or skip to keep signing in with 1-click Akun VZ.`
      : `Atur atau perbarui kata sandi OJS untuk @${session.username}, atau lewati untuk tetap masuk dengan 1-klik Akun VZ.`;

  const turnstileHeadTag = hasTurnstile
    ? `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>`
    : '';
  const turnstileBlock = hasTurnstile
    ? `<div class="turnstile-wrap"><div class="cf-turnstile" data-sitekey="${escapeHtml(siteKey)}" data-action="ojs_setup_password"></div></div>`
    : '';

  const errorBanner = errorMessage
    ? `<div role="alert" class="error-banner">${escapeHtml(errorMessage)}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>${escapeHtml(titleText)} — VZ Journal OJS</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" />
  ${turnstileHeadTag}
  <script>
    (function(){
      try {
        var m = localStorage.getItem('vz_theme_mode') || localStorage.getItem('vz_journal_theme') || localStorage.getItem('vz_library_theme');
        var dark = m === 'dark' || ((!m || m === 'system') && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (dark) document.documentElement.classList.add('dark');
      } catch (e) {}
    })();
  </script>
  <style>
    :root {
      --bg: #F0F4F9;
      --card: #FFFFFF;
      --text: #1F1F1F;
      --muted: #444746;
      --border: #747775;
      --border-soft: #E0E2E0;
      --surface-soft: #F8FAFD;
      --accent: #0B57D0;
      --accent-hover: #0842A0;
      --accent-soft: #D3E3FD;
      --error-bg: #FCE8E6;
      --error-text: #B3261E;
      --weak: #B3261E;
      --fair: #E37400;
      --good: #0B57D0;
      --strong: #137333;
    }
    html.dark {
      --bg: #111318;
      --card: #1B1E26;
      --text: #E3E3E3;
      --muted: #A8ABB4;
      --border: #5E636E;
      --border-soft: #2D323E;
      --surface-soft: #13161C;
      --accent: #A8C7FA;
      --accent-hover: #8AB4F8;
      --accent-soft: #004A77;
      --error-bg: #3F1618;
      --error-text: #F2B8B5;
      --weak: #F28B82;
      --fair: #FDD663;
      --good: #8AB4F8;
      --strong: #81C995;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      background: var(--bg);
      color: var(--text);
      font-family: 'DM Sans', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .shell { width: 100%; max-width: 1040px; }
    .card {
      background: var(--card);
      border-radius: 28px;
      padding: 40px 44px;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.05);
      border: 1px solid var(--border-soft);
    }
    .grid {
      display: grid;
      grid-template-columns: 5fr 7fr;
      gap: 48px;
      align-items: start;
    }
    @media (max-width: 860px) {
      .card { padding: 28px 22px; border-radius: 22px; }
      .grid { grid-template-columns: 1fr; gap: 28px; }
    }
    .brand-row {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .brand-mark {
      width: 44px;
      height: 44px;
      border-radius: 14px;
      background: #0B57D0;
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-weight: 700;
      font-size: 18px;
      letter-spacing: -0.03em;
    }
    .brand-label {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 13px;
      font-weight: 600;
      color: var(--muted);
    }
    h1 {
      margin: 22px 0 0;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 32px;
      line-height: 1.2;
      font-weight: 600;
      letter-spacing: -0.015em;
    }
    .subtitle {
      margin: 12px 0 0;
      font-size: 15px;
      line-height: 1.55;
      color: var(--muted);
    }
    .user-chip {
      margin-top: 24px;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 16px;
      background: var(--surface-soft);
      border: 1px solid var(--border-soft);
    }
    .avatar {
      width: 44px;
      height: 44px;
      border-radius: 999px;
      background: #0B57D0;
      color: #FFFFFF;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-weight: 600;
      font-size: 17px;
      flex-shrink: 0;
    }
    .user-meta { min-width: 0; }
    .user-name { font-weight: 600; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .user-sub { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .form-col { padding-top: 16px; }
    @media (max-width: 860px) { .form-col { padding-top: 0; } }
    .field { margin-bottom: 16px; }
    .field label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 6px;
      color: var(--text);
    }
    .field input {
      width: 100%;
      padding: 13px 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
      font-size: 15px;
      font-family: inherit;
      outline: none;
      transition: border-color 120ms ease;
    }
    .field input:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent);
    }
    .toggle-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      font-size: 13px;
      color: var(--muted);
      cursor: pointer;
      user-select: none;
    }
    .toggle-row input { width: 16px; height: 16px; accent-color: #0B57D0; cursor: pointer; }
    .strength-wrap { margin: 0 0 18px; }
    .bars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 8px; }
    .bar { height: 5px; border-radius: 999px; background: var(--border-soft); transition: background 140ms ease; }
    .strength-label { font-size: 12px; font-weight: 600; color: var(--muted); }
    .hint {
      font-size: 12.5px;
      line-height: 1.55;
      color: var(--muted);
      margin: 0 0 18px;
    }
    .error-banner {
      margin-bottom: 16px;
      padding: 11px 14px;
      border-radius: 10px;
      background: var(--error-bg);
      color: var(--error-text);
      font-size: 13px;
      font-weight: 500;
    }
    .turnstile-wrap { margin: 0 0 18px; }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 12px;
      margin-top: 8px;
    }
    .btn-text {
      border: 1px solid var(--border-soft);
      background: transparent;
      color: var(--accent);
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      padding: 10px 18px;
      border-radius: 999px;
      cursor: pointer;
    }
    .btn-text:hover { background: rgba(11, 87, 208, 0.08); }
    .btn-primary {
      border: none;
      background: #0B57D0;
      color: #FFFFFF;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      padding: 11px 22px;
      border-radius: 999px;
      cursor: pointer;
    }
    html.dark .btn-primary { background: #A8C7FA; color: #041E49; }
    .btn-primary:hover { filter: brightness(0.95); }
    .btn-primary:disabled { opacity: 0.55; cursor: not-allowed; }
    footer {
      margin-top: 14px;
      padding: 0 8px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-size: 12px;
      color: var(--muted);
    }
    footer a { color: var(--muted); text-decoration: none; }
    footer a:hover { text-decoration: underline; }
    .lang-links { display: inline-flex; gap: 10px; align-items: center; }
  </style>
</head>
<body>
  <div class="shell">
    <main class="card">
      <div class="grid">
        <div>
          <div class="brand-row">
            <span class="brand-mark">VZ</span>
            <span class="brand-label">Akun VZ &middot; OJS Editorial</span>
          </div>
          <h1>${escapeHtml(titleText)}</h1>
          <p class="subtitle">${escapeHtml(subtitleText)}</p>

          <div class="user-chip">
            <div class="avatar">${initials}</div>
            <div class="user-meta">
              <div class="user-name">${fullNameEsc}</div>
              <div class="user-sub">@${usernameEsc} &middot; ${emailEsc}</div>
            </div>
          </div>
        </div>

        <div class="form-col">
          ${errorBanner}
          <form method="POST" action="/auth/setup-password" id="vzSetupPwForm">
            <input type="hidden" name="csrf" value="${csrfEsc}" />
            <input type="hidden" name="lang" value="${lang}" />

            <div class="field">
              <label for="vzPw">${lang === 'en' ? 'New OJS Password' : 'Kata Sandi OJS Baru'}</label>
              <input id="vzPw" name="password" type="password" autocomplete="new-password" minlength="8" maxlength="72" placeholder="${lang === 'en' ? 'At least 8 chars, letter & number' : 'Minimal 8 karakter, huruf & angka'}" />
            </div>

            <div class="field">
              <label for="vzPwConfirm">${lang === 'en' ? 'Confirm Password' : 'Konfirmasi Kata Sandi'}</label>
              <input id="vzPwConfirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" maxlength="72" placeholder="${lang === 'en' ? 'Repeat password' : 'Ulangi kata sandi'}" />
            </div>

            <label class="toggle-row">
              <input type="checkbox" id="vzShowPw" />
              <span>${lang === 'en' ? 'Show password' : 'Tampilkan kata sandi'}</span>
            </label>

            <div class="strength-wrap" id="vzStrengthWrap" hidden>
              <div class="bars">
                <div class="bar" data-bar="1"></div>
                <div class="bar" data-bar="2"></div>
                <div class="bar" data-bar="3"></div>
                <div class="bar" data-bar="4"></div>
              </div>
              <div class="strength-label" id="vzStrengthLabel"></div>
            </div>

            <p class="hint">
              ${lang === 'en'
                ? `Optional: You can always sign in seamlessly via 1-click Akun VZ without a password. Setting a password also lets you sign in via standard OJS credentials. After continuing, you will go to ${returnToEsc}.`
                : `Opsional: Anda tetap bisa masuk kapan saja lewat 1-klik Akun VZ tanpa kata sandi. Mengatur kata sandi memudahkan login langsung pada form OJS standar. Setelah selesai, Anda diarahkan ke ${returnToEsc}.`}
            </p>

            ${turnstileBlock}

            <div class="actions">
              <button type="submit" name="intent" value="skip" formnovalidate class="btn-text">
                ${lang === 'en' ? 'Skip for now' : 'Lewati untuk sekarang'}
              </button>
              <button type="submit" name="intent" value="save" id="vzSaveBtn" class="btn-primary">
                ${lang === 'en' ? 'Save password & continue' : 'Simpan kata sandi & lanjutkan'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>

    <footer>
      <div class="lang-links">
        <span>${lang === 'en' ? 'Language:' : 'Bahasa:'}</span>
        <a href="/auth/setup-password?lang=id">Indonesia</a>
        <span>&middot;</span>
        <a href="/auth/setup-password?lang=en">English</a>
      </div>
      <div class="lang-links">
        <a href="${ojsHomeEsc}">Beranda OJS</a>
        <span>&middot;</span>
        <a href="${portalUrlEsc}">Portal Riset</a>
        <span>&middot;</span>
        <a href="https://myaccount.vz.gay" target="_blank" rel="noopener noreferrer">Akun VZ</a>
      </div>
    </footer>
  </div>

  <script>
    (function(){
      var lang = ${JSON.stringify(lang)};
      var pw = document.getElementById('vzPw');
      var pw2 = document.getElementById('vzPwConfirm');
      var show = document.getElementById('vzShowPw');
      var wrap = document.getElementById('vzStrengthWrap');
      var label = document.getElementById('vzStrengthLabel');
      var bars = wrap ? wrap.querySelectorAll('.bar') : [];
      var labels = lang === 'en'
        ? { weak: 'Weak (use 8+ chars with letters & numbers)', fair: 'Fair', good: 'Good', strong: 'Strong' }
        : { weak: 'Lemah (gunakan min. 8 karakter, huruf & angka)', fair: 'Cukup', good: 'Baik', strong: 'Kuat' };

      if (show && pw && pw2) {
        show.addEventListener('change', function(){
          var t = show.checked ? 'text' : 'password';
          pw.type = t;
          pw2.type = t;
        });
      }

      if (pw && wrap && label) {
        pw.addEventListener('input', function(){
          var v = pw.value || '';
          if (!v.length) { wrap.hidden = true; return; }
          wrap.hidden = false;
          var score = 0;
          if (v.length >= 8) score++;
          if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
          if (/[0-9]/.test(v)) score++;
          if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) score++;
          score = Math.min(4, Math.max(1, score));
          var level = score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong';
          var colorVar = 'var(--' + level + ')';
          for (var i = 0; i < bars.length; i++) {
            bars[i].style.background = i < score ? colorVar : 'var(--border-soft)';
          }
          label.style.color = colorVar;
          label.textContent = labels[level];
        });
      }
    })();
  </script>
</body>
</html>`;
}

function noIndexHeaders(extra?: Record<string, string>): Headers {
  const h = new Headers({
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    ...extra,
  });
  return h;
}

export async function handleOjsEdgeSsoRoute(
  request: Request,
  env: Env,
  route: HostRouteResolution,
): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (
    pathname !== '/auth/login' &&
    pathname !== '/auth/callback' &&
    pathname !== '/auth/setup-password' &&
    pathname !== '/auth/logout'
  ) {
    return null;
  }

  const ojsOrigin = `https://${route.ojsHost}`;
  const issuer = getOidcIssuer(env);
  const clientId = getOidcClientId(env);
  const scope = getOidcScope(env);
  const signingSecret = getSharedSsoSigningSecret(env);
  const isHttps = url.protocol === 'https:' || route.isProductionVzDomain;

  // --- 1. GET / HEAD /auth/login ---
  if (pathname === '/auth/login' && (request.method === 'GET' || request.method === 'HEAD')) {
    if (isPrefetchOrBotProbe(request)) {
      return new Response(null, { status: 204, headers: noIndexHeaders() });
    }

    const returnTo = sanitizeReturnTo(url.searchParams.get('returnTo'), '/index/id/submissions');
    const intent = url.searchParams.get('intent') === 'setup-password' ? 'setup-password' : '';
    const callbackHost = route.role === 'ojs-alias' ? route.normalizedHost : route.ojsHost;
    const redirectUri = `https://${callbackHost}/auth/callback`;

    const state = randomBase64Url(24);
    const codeVerifier = randomBase64Url(32);
    const codeChallenge = await sha256Base64Url(codeVerifier);
    const nonce = randomBase64Url(16);

    const tx: OjsPkceTx = {
      state,
      codeVerifier,
      nonce,
      redirectUri,
      returnTo,
      intent,
    };

    const txJson = JSON.stringify(tx);
    if (env.JOURNAL_KV) {
      await env.JOURNAL_KV.put(`ojs:pkce:${state}`, txJson, {
        expirationTtl: OJS_PKCE_TTL_SECONDS,
      }).catch(() => undefined);
    }

    const signedCookie = await signHmacPayload(txJson, signingSecret);
    const authorizeUrl = new URL(`${issuer}/oauth/authorize`);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('client_id', clientId);
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('scope', scope);
    authorizeUrl.searchParams.set('state', state);
    authorizeUrl.searchParams.set('nonce', nonce);
    authorizeUrl.searchParams.set('code_challenge', codeChallenge);
    authorizeUrl.searchParams.set('code_challenge_method', 'S256');

    return new Response(null, {
      status: 302,
      headers: {
        Location: authorizeUrl.toString(),
        'Set-Cookie': buildCookieHeader(OJS_PKCE_COOKIE, signedCookie, OJS_PKCE_TTL_SECONDS, isHttps),
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      },
    });
  }

  // --- 2. GET /auth/callback ---
  if (pathname === '/auth/callback' && request.method === 'GET') {
    const oauthError = url.searchParams.get('error');
    if (oauthError) {
      return Response.redirect(
        `${ojsOrigin}/index/id/login?sso_error=${encodeURIComponent(oauthError)}`,
        302,
      );
    }

    const code = (url.searchParams.get('code') ?? '').trim();
    const state = (url.searchParams.get('state') ?? '').trim();
    if (!code || !state) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=missing_code`, 302);
    }

    let tx: OjsPkceTx | null = null;
    if (env.JOURNAL_KV) {
      const kvRaw = await env.JOURNAL_KV.get(`ojs:pkce:${state}`).catch(() => null);
      if (kvRaw) {
        await env.JOURNAL_KV.delete(`ojs:pkce:${state}`).catch(() => undefined);
        try {
          tx = JSON.parse(kvRaw) as OjsPkceTx;
        } catch {
          tx = null;
        }
      }
    }

    if (!tx) {
      const cookies = parseCookieHeader(request.headers.get('Cookie'));
      const rawCookie = cookies[OJS_PKCE_COOKIE];
      if (rawCookie) {
        tx = await verifyHmacPayload<OjsPkceTx>(rawCookie, signingSecret);
      }
    }

    if (!tx || tx.state !== state) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=invalid_state`, 302);
    }

    const envRecord = env as unknown as Record<string, unknown>;
    const configuredSecret =
      typeof envRecord.VZ_OIDC_CLIENT_SECRET === 'string' && envRecord.VZ_OIDC_CLIENT_SECRET.trim()
        ? envRecord.VZ_OIDC_CLIENT_SECRET.trim()
        : '';

    const exchangeToken = async (includeSecret: boolean) => {
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        code,
        redirect_uri: tx!.redirectUri,
        code_verifier: tx!.codeVerifier,
      });
      if (includeSecret && configuredSecret) {
        form.set('client_secret', configuredSecret);
      }
      return fetchAccountsOidc(env, `${issuer}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
      });
    };

    let tokenRes = await exchangeToken(Boolean(configuredSecret));
    if (!tokenRes.ok && configuredSecret && tokenRes.status === 401) {
      const errText = await tokenRes.text().catch(() => '');
      if (errText.includes('client_secret_hash is not configured')) {
        tokenRes = await exchangeToken(false);
      } else {
        return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=token_exchange`, 302);
      }
    }

    if (!tokenRes.ok) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=token_exchange`, 302);
    }

    const tokenData = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
      id_token?: string;
    } | null;
    const accessToken = tokenData?.access_token?.trim();
    if (!accessToken) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=token_exchange`, 302);
    }

    let verifiedIdSub: string | undefined;
    if (typeof tokenData?.id_token === 'string' && tokenData.id_token.trim()) {
      const idClaims = await verifyOidcIdToken(tokenData.id_token.trim(), {
        issuer,
        clientId,
        expectedNonce: tx.nonce,
        env,
      });
      if (!idClaims) {
        return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=invalid_id_token`, 302);
      }
      verifiedIdSub = idClaims.sub;
    }

    const userInfoRes = await fetchAccountsOidc(env, `${issuer}/oauth/userinfo`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!userInfoRes.ok) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=userinfo_failed`, 302);
    }

    const profile = (await userInfoRes.json().catch(() => null)) as Record<string, unknown> | null;
    const sub = typeof profile?.sub === 'string' ? profile.sub.trim() : '';
    if (!sub || (verifiedIdSub && verifiedIdSub !== sub)) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=invalid_sub`, 302);
    }

    const preferredUsername =
      typeof profile?.preferred_username === 'string' ? profile.preferred_username.trim() : '';
    const primaryEmail = typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
    const vzMail = typeof profile?.vz_mail === 'string' ? profile.vz_mail.trim().toLowerCase() : '';
    const givenName = typeof profile?.given_name === 'string' ? profile.given_name.trim() : '';
    const middleName = typeof profile?.middle_name === 'string' ? profile.middle_name.trim() : '';
    const familyName = typeof profile?.family_name === 'string' ? profile.family_name.trim() : '';
    const combinedFamily = [middleName, familyName].filter(Boolean).join(' ').trim();
    const fullName =
      (typeof profile?.name === 'string' && profile.name.trim()) ||
      [givenName, combinedFamily].filter(Boolean).join(' ') ||
      preferredUsername ||
      'Pengguna VZ';

    let provisioned;
    try {
      provisioned = await provisionOrSyncOjsSsoUser(env, {
        sub,
        preferredUsername,
        fullName,
        givenName,
        familyName: combinedFamily,
        primaryEmail,
        vzMail,
        emailVerified: Boolean(profile?.email_verified),
        vzMailActivated: Boolean(profile?.vz_mail_activated),
      });
    } catch (err) {
      const codeParam =
        err instanceof Error && err.message === 'unverified_email'
          ? 'unverified_email'
          : 'provision_failed';
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=${codeParam}`, 302);
    }

    if (provisioned.disabled) {
      return Response.redirect(`${ojsOrigin}/index/id/login?sso_error=account_disabled`, 302);
    }

    const showPasswordSetup = provisioned.needsPasswordSetup || tx.intent === 'setup-password';
    const jti = randomBase64Url(18);
    const nowSec = Math.floor(Date.now() / 1000);
    const ticketPayload: OjsHandoffTicket = {
      jti,
      userId: provisioned.userId,
      sub,
      nextUrl: showPasswordSetup ? '/auth/setup-password' : tx.returnTo,
      exp: nowSec + OJS_HANDOFF_TTL_SECONDS,
    };

    if (env.JOURNAL_KV) {
      await env.JOURNAL_KV.put(`ojs:handoff:${jti}`, JSON.stringify(ticketPayload), {
        expirationTtl: OJS_HANDOFF_TTL_SECONDS,
      }).catch(() => undefined);
    }

    const signedTicket = await signHmacPayload(JSON.stringify(ticketPayload), signingSecret);
    const handoffUrl = `${ojsOrigin}/index/id/vzauth/handoff?ticket=${encodeURIComponent(signedTicket)}`;

    const headers = noIndexHeaders({
      Location: handoffUrl,
    });
    headers.append('Set-Cookie', buildCookieHeader(OJS_PKCE_COOKIE, '', 0, isHttps));

    if (showPasswordSetup) {
      const setupSession: OjsPasswordSetupSession = {
        userId: provisioned.userId,
        sub,
        username: provisioned.username,
        email: provisioned.email,
        fullName: provisioned.fullName,
        isNewUser: provisioned.isNewUser,
        returnTo: tx.returnTo,
        csrf: randomBase64Url(18),
        exp: nowSec + OJS_PW_SETUP_TTL_SECONDS,
      };
      const signedSetup = await signHmacPayload(JSON.stringify(setupSession), signingSecret);
      headers.append(
        'Set-Cookie',
        buildCookieHeader(OJS_PW_SETUP_COOKIE, signedSetup, OJS_PW_SETUP_TTL_SECONDS, isHttps),
      );
    }

    return new Response(null, { status: 302, headers });
  }

  // --- 3. GET / POST /auth/setup-password ---
  if (pathname === '/auth/setup-password') {
    const cookies = parseCookieHeader(request.headers.get('Cookie'));
    const rawSetupCookie = cookies[OJS_PW_SETUP_COOKIE];
    const setupSession = rawSetupCookie
      ? await verifyHmacPayload<OjsPasswordSetupSession>(rawSetupCookie, signingSecret)
      : null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!setupSession || !setupSession.userId || !setupSession.sub || setupSession.exp < nowSec) {
      return new Response(null, {
        status: 302,
        headers: noIndexHeaders({
          Location: `${ojsOrigin}/auth/login?intent=setup-password`,
        }),
      });
    }

    const envRec = env as unknown as Record<string, unknown>;
    const hasTurnstile = Boolean(
      typeof envRec.TURNSTILE_SECRET === 'string' && envRec.TURNSTILE_SECRET.trim(),
    );
    const siteKey =
      (typeof envRec.TURNSTILE_SITE_KEY === 'string' && envRec.TURNSTILE_SITE_KEY.trim()) ||
      TURNSTILE_SITE_KEY;

    if (request.method === 'GET' || request.method === 'HEAD') {
      const lang: 'id' | 'en' = url.searchParams.get('lang') === 'en' ? 'en' : 'id';
      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
        });
      }
      const html = renderSetupPasswordHtml({
        session: setupSession,
        ojsHost: route.ojsHost,
        portalHost: route.portalHost,
        lang,
        hasTurnstile,
        siteKey,
      });
      return new Response(html, {
        status: 200,
        headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
      });
    }

    if (request.method === 'POST') {
      const formData = await request.formData().catch(() => null);
      const lang: 'id' | 'en' = formData?.get('lang') === 'en' ? 'en' : 'id';
      const csrfProvided = String(formData?.get('csrf') ?? '');
      if (!(await timingSafeEquals(setupSession.csrf, csrfProvided))) {
        return new Response('Forbidden: Invalid CSRF token', {
          status: 403,
          headers: noIndexHeaders(),
        });
      }

      const intent = String(formData?.get('intent') ?? 'save');
      const targetAfter = `${ojsOrigin}${sanitizeReturnTo(setupSession.returnTo, '/index/id/submissions')}`;

      if (intent === 'skip') {
        await updateOjsUserPasswordViaHyperdrive(env, {
          userId: setupSession.userId,
          sub: setupSession.sub,
          mode: 'skip',
        }).catch(() => undefined);

        const headers = noIndexHeaders({ Location: targetAfter });
        headers.append('Set-Cookie', buildCookieHeader(OJS_PW_SETUP_COOKIE, '', 0, isHttps));
        return new Response(null, { status: 302, headers });
      }

      if (hasTurnstile) {
        const turnstileToken = formData?.get('cf-turnstile-response');
        const verdict = await verifyTurnstileToken({
          token: typeof turnstileToken === 'string' ? turnstileToken : '',
          expectedAction: 'ojs_setup_password',
          remoteIp: extractClientIp(request.headers),
          env,
        });
        if (!verdict.ok) {
          const html = renderSetupPasswordHtml({
            session: setupSession,
            ojsHost: route.ojsHost,
            portalHost: route.portalHost,
            lang,
            hasTurnstile,
            siteKey,
            errorMessage:
              lang === 'en'
                ? 'Security verification failed. Please complete the check and try again.'
                : 'Verifikasi keamanan gagal. Silakan selesaikan pemeriksaan lalu coba lagi.',
          });
          return new Response(html, {
            status: 403,
            headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
          });
        }
      }

      const password = String(formData?.get('password') ?? '');
      const confirmPassword = String(formData?.get('confirmPassword') ?? '');
      const strength = evaluatePasswordStrength(password);

      if (!strength.valid) {
        const html = renderSetupPasswordHtml({
          session: setupSession,
          ojsHost: route.ojsHost,
          portalHost: route.portalHost,
          lang,
          hasTurnstile,
          siteKey,
          errorMessage:
            lang === 'en'
              ? 'Password must be at least 8 characters and include both letters and numbers.'
              : 'Kata sandi minimal 8 karakter serta mengandung huruf dan angka.',
        });
        return new Response(html, {
          status: 400,
          headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
        });
      }

      if (password !== confirmPassword) {
        const html = renderSetupPasswordHtml({
          session: setupSession,
          ojsHost: route.ojsHost,
          portalHost: route.portalHost,
          lang,
          hasTurnstile,
          siteKey,
          errorMessage:
            lang === 'en'
              ? 'Password confirmation does not match.'
              : 'Konfirmasi kata sandi tidak cocok.',
        });
        return new Response(html, {
          status: 400,
          headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
        });
      }

      const updateResult = await updateOjsUserPasswordViaHyperdrive(env, {
        userId: setupSession.userId,
        sub: setupSession.sub,
        mode: 'save',
        newPassword: password,
      });

      if (!updateResult.ok) {
        const html = renderSetupPasswordHtml({
          session: setupSession,
          ojsHost: route.ojsHost,
          portalHost: route.portalHost,
          lang,
          hasTurnstile,
          siteKey,
          errorMessage:
            lang === 'en'
              ? 'Unable to save password right now. Please try again.'
              : 'Gagal menyimpan kata sandi saat ini. Silakan coba lagi.',
        });
        return new Response(html, {
          status: 500,
          headers: noIndexHeaders({ 'Content-Type': 'text/html; charset=utf-8' }),
        });
      }

      const headers = noIndexHeaders({ Location: targetAfter });
      headers.append('Set-Cookie', buildCookieHeader(OJS_PW_SETUP_COOKIE, '', 0, isHttps));
      return new Response(null, { status: 302, headers });
    }
  }

  // --- 4. GET / POST /auth/logout ---
  if (pathname === '/auth/logout') {
    if (isPrefetchOrBotProbe(request)) {
      return new Response(null, { status: 204, headers: noIndexHeaders() });
    }
    const headers = noIndexHeaders({
      Location: `${ojsOrigin}/index/id/login/signOut`,
    });
    headers.append('Set-Cookie', buildCookieHeader(OJS_PW_SETUP_COOKIE, '', 0, isHttps));
    headers.append('Set-Cookie', buildCookieHeader(OJS_PKCE_COOKIE, '', 0, isHttps));
    return new Response(null, { status: 302, headers });
  }

  return null;
}

export interface OjsAuthPageMeta {
  kind: 'login' | 'register' | 'lost_password';
  turnstileAction: 'ojs_login' | 'ojs_register' | 'ojs_lost_password';
}

export function resolveOjsAuthPageKind(pathname: string): OjsAuthPageMeta | null {
  if (/\/login\/(?:lostPassword|requestResetPassword)\/?$/i.test(pathname)) {
    return { kind: 'lost_password', turnstileAction: 'ojs_lost_password' };
  }
  if (/\/login(?:\/(?:index|signIn))?\/?$/i.test(pathname)) {
    return { kind: 'login', turnstileAction: 'ojs_login' };
  }
  if (/\/user\/register(?:User)?\/?$/i.test(pathname)) {
    return { kind: 'register', turnstileAction: 'ojs_register' };
  }
  return null;
}

function serializeSafeInlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * Edge HTMLRewriter fallback for OJS 3.6 auth pages (`/login`, `/user/register`, `/login/lostPassword`).
 * No-ops when VzAuthPlugin already rendered `.vz-sso-box` and Turnstile; guarantees Akun VZ SSO card
 * and `.cf-turnstile` widget are present before `</body>` if OJS template hooks are inactive.
 */
export function injectOjsEdgeAuthFallback(
  response: Response,
  pathname: string,
  canonicalHost: string,
  env: Env,
): Response {
  const authPage = resolveOjsAuthPageKind(pathname);
  if (!authPage) {
    return response;
  }

  const siteKey = (env.TURNSTILE_SITE_KEY ?? '').trim() || TURNSTILE_SITE_KEY;
  const buttonLabel = (env.AUTH0_BUTTON_LABEL ?? '').trim() || 'Masuk dengan Akun VZ';
  const ssoStartUrl = `https://${canonicalHost}/auth/login`;
  const setupPasswordUrl = `https://${canonicalHost}/auth/login?intent=setup-password`;

  let hasSsoBox = false;
  let hasTurnstileWidget = false;
  let hasTurnstileScript = false;

  const cleanHeaders = new Headers(response.headers);
  cleanHeaders.delete('content-length');
  const sourceResponse = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: cleanHeaders,
  });

  return new HTMLRewriter()
    .on('.vz-sso-box', {
      element() {
        hasSsoBox = true;
      },
    })
    .on('.cf-turnstile', {
      element() {
        hasTurnstileWidget = true;
      },
    })
    .on('script[src*="challenges.cloudflare.com/turnstile"]', {
      element() {
        hasTurnstileScript = true;
      },
    })
    .on('body', {
      element(el) {
        el.onEndTag((endTag) => {
          const needsSso = authPage.kind !== 'lost_password' && !hasSsoBox;
          const needsTurnstile = !hasTurnstileWidget && !hasTurnstileScript;
          if (!needsSso && !needsTurnstile) {
            return;
          }

          const configJson = serializeSafeInlineJson({
            kind: authPage.kind,
            turnstileAction: authPage.turnstileAction,
            siteKey,
            ssoStartUrl,
            setupPasswordUrl,
            buttonLabel,
            needsSso,
            needsTurnstile: !hasTurnstileWidget,
          });

          const turnstileScriptTag = !hasTurnstileScript
            ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>'
            : '';

          const fallbackScript = `${turnstileScriptTag}<script>
(function(){
  var cfg = ${configJson};
  function mount() {
    var form = document.getElementById('login') || document.getElementById('register') || document.getElementById('lostPasswordForm') || document.querySelector('form.cmp_form');
    if (cfg.needsSso && !document.querySelector('.vz-sso-box')) {
      var targetParent = form ? form.parentNode : document.querySelector('.page_error, .page_login, .page_register, main, .pkp_structure_main');
      var anchor = form || (targetParent ? targetParent.querySelector('.cmp_back_link, .buttons') : null);
      if (targetParent) {
        var box = document.createElement('div');
        box.className = 'vz-sso-box';
        box.setAttribute('style', 'margin:1rem 0 1.4rem;padding:1rem 1.1rem;border:1px solid #d1d5db;border-radius:12px;background:#ffffff;max-width:460px;box-sizing:border-box;');
        var btn = document.createElement('a');
        btn.href = cfg.ssoStartUrl;
        btn.rel = 'nofollow';
        btn.textContent = cfg.kind === 'register' ? 'Daftar & Masuk Instan dengan Akun VZ' : cfg.buttonLabel;
        btn.setAttribute('style', 'display:flex;justify-content:center;align-items:center;width:100%;padding:0.72rem 1rem;border-radius:999px;background:#0b57d0;color:#ffffff;font-weight:600;font-size:0.9rem;text-decoration:none;box-sizing:border-box;');
        box.appendChild(btn);
        var caption = document.createElement('p');
        caption.textContent = 'Single Sign-On Ekosistem vz.gay (Penulis, Mitra Bestari, & Pembaca)';
        caption.setAttribute('style', 'margin:0.55rem 0 0;font-size:0.78rem;color:#475569;text-align:center;line-height:1.4;');
        box.appendChild(caption);
        if (cfg.kind === 'login') {
          var sub = document.createElement('p');
          sub.setAttribute('style', 'margin:0.35rem 0 0;font-size:0.76rem;text-align:center;');
          var link = document.createElement('a');
          link.href = cfg.setupPasswordUrl;
          link.rel = 'nofollow';
          link.textContent = 'Buat / perbarui kata sandi OJS via Akun VZ';
          link.setAttribute('style', 'color:#0b57d0;text-decoration:underline;');
          sub.appendChild(link);
          box.appendChild(sub);
        }
        targetParent.insertBefore(box, anchor || null);
      }
    }
    if (cfg.needsTurnstile && form && !form.querySelector('.cf-turnstile') && cfg.siteKey) {
      var ts = document.createElement('div');
      ts.className = 'cf-turnstile';
      ts.setAttribute('data-sitekey', cfg.siteKey);
      ts.setAttribute('data-action', cfg.turnstileAction);
      ts.style.margin = '1rem 0';
      var buttons = form.querySelector('.buttons') || form.querySelector('button[type="submit"]');
      if (buttons && buttons.parentNode) {
        buttons.parentNode.insertBefore(ts, buttons);
      } else {
        form.appendChild(ts);
      }
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        try { window.turnstile.render(ts); } catch (e) {}
      }
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    setTimeout(mount, 0);
  }
})();
</script>`;
          endTag.before(fallbackScript, { html: true });
        });
      },
    })
    .transform(sourceResponse);
}
