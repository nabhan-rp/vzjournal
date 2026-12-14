import { getHyperdriveBinding } from './cloudflareEnv';
import { lookupOjsScholarReadOnly } from './ojsHyperdriveRepo';
import { getReadOnlyUserShelfSummary } from './portalD1Repo';
import { SEED_SCHOLARLY_PAPERS } from './seedCatalog';

export interface PortalSessionUser {
  sid: string;
  sub: string;
  username: string;
  name: string;
  email: string;
  emailVerified: boolean;
  vzMail: string;
  vzMailActivated: boolean;
  orcid: string | null;
  exp: number;
}

interface PkceTransaction {
  state: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  returnTo: string;
}

const SESSION_COOKIE_NAME = 'vzj_session';
const PKCE_COOKIE_NAME = '__vzj_pkce';
const SESSION_TTL_SECONDS = 7 * 86400;
const PKCE_TTL_SECONDS = 600;

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToString(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function randomBase64Url(byteCount = 32): string {
  const buf = new Uint8Array(byteCount);
  crypto.getRandomValues(buf);
  return base64UrlEncode(buf);
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return base64UrlEncode(new Uint8Array(digest));
}

function getSigningSecret(env: Partial<Env>): string {
  const rec = env as unknown as Record<string, unknown>;
  const s =
    (typeof rec.SESSION_SECRET === 'string' && rec.SESSION_SECRET.trim()) ||
    (typeof rec.INTERNAL_RPC_SECRET === 'string' && rec.INTERNAL_RPC_SECRET.trim()) ||
    'vzjournal-ephemeral-session-key';
  return s;
}

async function signPayload(payloadJson: string, secret: string): Promise<string> {
  const dataB64 = base64UrlEncode(new TextEncoder().encode(payloadJson));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(dataB64));
  const sigB64 = base64UrlEncode(new Uint8Array(sigBuf));
  return `${dataB64}.${sigB64}`;
}

async function verifySignedPayload<T>(token: string, secret: string): Promise<T | null> {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const dataB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  if (!dataB64 || !sigB64) return null;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const sigPad = sigB64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((sigB64.length + 3) % 4);
    const sigBin = atob(sigPad);
    const sigBytes = new Uint8Array(sigBin.length);
    for (let i = 0; i < sigBin.length; i++) {
      sigBytes[i] = sigBin.charCodeAt(i);
    }
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(dataB64),
    );
    if (!valid) return null;
    return JSON.parse(base64UrlDecodeToString(dataB64)) as T;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const map: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (name) {
      map[name] = decodeURIComponent(val);
    }
  }
  return map;
}

function buildCookieHeader(
  name: string,
  value: string,
  maxAge: number,
  isHttps: boolean,
): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function sanitizeReturnTo(raw: string | null): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  return trimmed;
}

function normalizeOrcid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return m ? m[1].toUpperCase() : null;
}

function getIssuer(env: Env): string {
  const rec = env as unknown as Record<string, unknown>;
  const raw =
    (typeof rec.VZ_ACCOUNTS_ISSUER === 'string' && rec.VZ_ACCOUNTS_ISSUER.trim()) ||
    'https://accounts.vz.gay';
  return raw.replace(/\/$/, '');
}

function getOidcClientId(env: Env): string {
  const rec = env as unknown as Record<string, unknown>;
  return (
    (typeof rec.VZ_OIDC_CLIENT_ID === 'string' && rec.VZ_OIDC_CLIENT_ID.trim()) ||
    'vzjournal'
  );
}

function getOidcScope(env: Env): string {
  const rec = env as unknown as Record<string, unknown>;
  return (
    (typeof rec.VZ_OIDC_SCOPE === 'string' && rec.VZ_OIDC_SCOPE.trim()) ||
    'openid profile email'
  );
}

function getMyAccountUrl(env: Env): string {
  const rec = env as unknown as Record<string, unknown>;
  return (
    (typeof rec.VZ_MYACCOUNT_URL === 'string' && rec.VZ_MYACCOUNT_URL.trim()) ||
    'https://myaccount.vz.gay'
  );
}

async function fetchAccountsService(
  env: Env,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const rec = env as unknown as Record<string, { fetch?: (u: string, i: RequestInit) => Promise<Response> }>;
  const binding = rec.VZACCOUNTS;
  if (binding && typeof binding.fetch === 'function') {
    return binding.fetch(url, init);
  }
  return fetch(url, init);
}

export async function readPortalSession(
  request: Request,
  env: Partial<Env>,
): Promise<PortalSessionUser | null> {
  const cookies = parseCookies(request.headers.get('Cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const secret = getSigningSecret(env);
  const verified = await verifySignedPayload<PortalSessionUser>(rawToken, secret);
  if (!verified || !verified.sub) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (verified.exp && verified.exp < nowSec) {
    return null;
  }

  return verified;
}

function resolvePortalOrigin(request: Request, normalizedHost: string): {
  origin: string;
  isHttps: boolean;
} {
  const incomingUrl = new URL(request.url);
  const isLocal =
    normalizedHost === 'localhost' ||
    normalizedHost.startsWith('127.0.0.1') ||
    incomingUrl.protocol === 'http:';
  if (isLocal && incomingUrl.hostname !== 'journal.vz.gay' && incomingUrl.hostname !== 'jurnal.vz.gay') {
    return { origin: `${incomingUrl.protocol}//${incomingUrl.host}`, isHttps: incomingUrl.protocol === 'https:' };
  }
  const canonical = normalizedHost === 'jurnal.vz.gay' ? 'jurnal.vz.gay' : 'journal.vz.gay';
  return { origin: `https://${canonical}`, isHttps: true };
}

/**
 * Handles portal OIDC PKCE (`S256`) routes (`/auth/login`, `/auth/callback`, `/auth/logout`, `/api/auth/session`).
 */
export async function handlePortalAuthRoute(
  request: Request,
  env: Env,
  normalizedHost: string,
): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (
    pathname !== '/auth/login' &&
    pathname !== '/auth/callback' &&
    pathname !== '/auth/logout' &&
    pathname !== '/api/auth/session'
  ) {
    return null;
  }

  const { origin, isHttps } = resolvePortalOrigin(request, normalizedHost);
  const issuer = getIssuer(env);
  const clientId = getOidcClientId(env);
  const scope = getOidcScope(env);
  const signingSecret = getSigningSecret(env);

  // --- 1. GET /auth/login ---
  if (pathname === '/auth/login' && request.method === 'GET') {
    const returnTo = sanitizeReturnTo(url.searchParams.get('returnTo'));
    const redirectUri = `${origin}/auth/callback`;
    const state = randomBase64Url(24);
    const codeVerifier = randomBase64Url(32);
    const codeChallenge = await sha256Base64Url(codeVerifier);
    const nonce = randomBase64Url(16);

    const tx: PkceTransaction = {
      state,
      codeVerifier,
      nonce,
      redirectUri,
      returnTo,
    };

    const txJson = JSON.stringify(tx);
    if (env.JOURNAL_KV) {
      await env.JOURNAL_KV.put(`portal:pkce:${state}`, txJson, {
        expirationTtl: PKCE_TTL_SECONDS,
      }).catch(() => undefined);
    }

    const signedCookie = await signPayload(txJson, signingSecret);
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
        'Set-Cookie': buildCookieHeader(PKCE_COOKIE_NAME, signedCookie, PKCE_TTL_SECONDS, isHttps),
        'Cache-Control': 'no-store',
      },
    });
  }

  // --- 2. GET /auth/callback ---
  if (pathname === '/auth/callback' && request.method === 'GET') {
    const oauthError = url.searchParams.get('error');
    if (oauthError) {
      return Response.redirect(
        `${origin}/?auth_error=${encodeURIComponent(oauthError)}`,
        302,
      );
    }

    const code = (url.searchParams.get('code') ?? '').trim();
    const state = (url.searchParams.get('state') ?? '').trim();
    if (!code || !state) {
      return Response.redirect(`${origin}/?auth_error=missing_code_or_state`, 302);
    }

    let tx: PkceTransaction | null = null;
    if (env.JOURNAL_KV) {
      const kvRaw = await env.JOURNAL_KV.get(`portal:pkce:${state}`).catch(() => null);
      if (kvRaw) {
        await env.JOURNAL_KV.delete(`portal:pkce:${state}`).catch(() => undefined);
        try {
          tx = JSON.parse(kvRaw) as PkceTransaction;
        } catch {
          tx = null;
        }
      }
    }

    if (!tx) {
      const cookies = parseCookies(request.headers.get('Cookie'));
      const rawCookie = cookies[PKCE_COOKIE_NAME];
      if (rawCookie) {
        tx = await verifySignedPayload<PkceTransaction>(rawCookie, signingSecret);
      }
    }

    if (!tx || tx.state !== state) {
      return Response.redirect(`${origin}/?auth_error=invalid_state`, 302);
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
      return fetchAccountsService(env, `${issuer}/oauth/token`, {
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
        return Response.redirect(`${origin}/?auth_error=token_exchange_failed`, 302);
      }
    }

    if (!tokenRes.ok) {
      return Response.redirect(`${origin}/?auth_error=token_exchange_failed`, 302);
    }

    const tokenData = (await tokenRes.json().catch(() => null)) as {
      access_token?: string;
    } | null;
    const accessToken = tokenData?.access_token?.trim();
    if (!accessToken) {
      return Response.redirect(`${origin}/?auth_error=missing_access_token`, 302);
    }

    const userInfoRes = await fetchAccountsService(env, `${issuer}/oauth/userinfo`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!userInfoRes.ok) {
      return Response.redirect(`${origin}/?auth_error=userinfo_failed`, 302);
    }

    const profile = (await userInfoRes.json().catch(() => null)) as Record<string, unknown> | null;
    const sub = typeof profile?.sub === 'string' ? profile.sub.trim() : '';
    if (!sub) {
      return Response.redirect(`${origin}/?auth_error=missing_sub`, 302);
    }

    const username =
      typeof profile?.preferred_username === 'string' ? profile.preferred_username.trim() : '';
    const email =
      typeof profile?.email === 'string' ? profile.email.trim().toLowerCase() : '';
    const vzMail =
      typeof profile?.vz_mail === 'string'
        ? profile.vz_mail.trim().toLowerCase()
        : username
          ? `${username.toLowerCase()}@vz.gay`
          : '';
    const name =
      (typeof profile?.name === 'string' && profile.name.trim()) || username || email || 'Akun VZ';

    const session: PortalSessionUser = {
      sid: randomBase64Url(18),
      sub,
      username,
      name,
      email,
      emailVerified: Boolean(profile?.email_verified),
      vzMail,
      vzMailActivated: Boolean(profile?.vz_mail_activated),
      orcid: normalizeOrcid(typeof profile?.orcid === 'string' ? profile.orcid : null),
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    };

    const sessionJson = JSON.stringify(session);
    if (env.JOURNAL_KV) {
      await env.JOURNAL_KV.put(`portal:sess:${session.sid}`, sessionJson, {
        expirationTtl: SESSION_TTL_SECONDS,
      }).catch(() => undefined);
    }

    const signedSession = await signPayload(sessionJson, signingSecret);
    const headers = new Headers({
      Location: `${origin}${tx.returnTo}`,
      'Cache-Control': 'no-store',
    });
    headers.append(
      'Set-Cookie',
      buildCookieHeader(SESSION_COOKIE_NAME, signedSession, SESSION_TTL_SECONDS, isHttps),
    );
    headers.append('Set-Cookie', buildCookieHeader(PKCE_COOKIE_NAME, '', 0, isHttps));

    return new Response(null, { status: 302, headers });
  }

  // --- 3. GET / POST /auth/logout ---
  if (pathname === '/auth/logout') {
    const current = await readPortalSession(request, env);
    if (current?.sid && env.JOURNAL_KV) {
      await env.JOURNAL_KV.delete(`portal:sess:${current.sid}`).catch(() => undefined);
    }

    const postLogout = `${origin}/`;
    const endSessionUrl = `${issuer}/oauth/logout?post_logout_redirect_uri=${encodeURIComponent(postLogout)}`;
    const headers = new Headers({
      Location: endSessionUrl,
      'Cache-Control': 'no-store',
    });
    headers.append('Set-Cookie', buildCookieHeader(SESSION_COOKIE_NAME, '', 0, isHttps));
    return new Response(null, { status: 302, headers });
  }

  // --- 4. GET /api/auth/session ---
  if (pathname === '/api/auth/session' && request.method === 'GET') {
    const myAccountUrl = getMyAccountUrl(env);
    const session = await readPortalSession(request, env);
    if (!session) {
      return Response.json(
        {
          authenticated: false,
          user: null,
          scholarMatch: null,
          links: {
            loginUrl: '/auth/login',
            myAccountUrl,
          },
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const queryOrcid = normalizeOrcid(url.searchParams.get('orcid'));
    const effectiveOrcid = queryOrcid ?? session.orcid;

    const emails = Array.from(
      new Set(
        [
          session.email,
          session.vzMail,
          session.username ? `${session.username.toLowerCase()}@vz.gay` : '',
          session.username ? `${session.username.toLowerCase()}@imy.li` : '',
        ].filter((e) => e.includes('@')),
      ),
    );

    const [ojsMatch, d1Summary] = await Promise.all([
      lookupOjsScholarReadOnly(getHyperdriveBinding(env, 'HYPERDRIVE'), {
        emails,
        orcid: effectiveOrcid,
      }),
      getReadOnlyUserShelfSummary(env.JOURNAL_PORTAL_DB, [
        session.sub,
        session.email,
        session.vzMail,
      ]),
    ]);

    const lowerName = session.name.trim().toLowerCase();
    const catalogMatches = SEED_SCHOLARLY_PAPERS.filter((paper) => {
      const nameMatch =
        lowerName.length >= 4 &&
        paper.authors.some((a) => a.toLowerCase().includes(lowerName));
      return nameMatch;
    });

    const matched =
      ojsMatch.matchedUser ||
      catalogMatches.length > 0 ||
      Boolean(effectiveOrcid && ojsMatch.orcid === effectiveOrcid);

    const roles = Array.from(
      new Set<'author' | 'reviewer'>([
        ...ojsMatch.roles,
        ...(catalogMatches.length > 0 ? (['author'] as const) : []),
      ]),
    );

    return Response.json(
      {
        authenticated: true,
        user: {
          sub: session.sub,
          username: session.username,
          name: session.name,
          email: session.email,
          vzMail: session.vzMail,
          orcid: ojsMatch.orcid ?? effectiveOrcid,
        },
        scholarMatch: {
          matched,
          roles,
          ojsUsername: ojsMatch.ojsUsername,
          orcid: ojsMatch.orcid ?? effectiveOrcid,
          authoredSubmissionsCount: ojsMatch.authoredSubmissionsCount,
          activeReviewsCount: ojsMatch.activeReviewsCount,
          completedReviewsCount: ojsMatch.completedReviewsCount,
          catalogArticlesCount: catalogMatches.length,
          savedShelfCount: d1Summary.shelfCount,
        },
        links: {
          myAccountUrl,
          logoutUrl: '/auth/logout',
          ojsSsoUrl: 'https://ojs.journal.vz.gay/auth/login',
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return null;
}
