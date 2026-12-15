export const TURNSTILE_SITE_KEY = '0x4AAAAAAGWaOorjmzmCqhEP';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type TurnstileVerdict =
  | { ok: true; hostname: string }
  | { ok: false; status: 403; error: string };

interface SiteverifyApiResponse {
  success?: boolean;
  action?: string;
  hostname?: string;
  'error-codes'?: string[];
}

export function extractClientIp(headers: Headers): string | undefined {
  const cfIp = headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return xff || undefined;
}

/**
 * Canonical server-side Cloudflare Turnstile Siteverify check.
 * Fails closed whenever token, secret, expected action, or approved hostname check fails.
 */
export async function verifyTurnstileToken(params: {
  token: unknown;
  expectedAction: string;
  remoteIp?: string;
  env: unknown;
}): Promise<TurnstileVerdict> {
  const { token, expectedAction, remoteIp, env } = params;
  const envRec = (env && typeof env === 'object' ? env : {}) as Record<string, unknown>;

  const secret =
    typeof envRec.TURNSTILE_SECRET === 'string' ? envRec.TURNSTILE_SECRET.trim() : '';

  const expectedHostnames = new Set(
    (typeof envRec.TURNSTILE_HOSTNAMES === 'string' ? envRec.TURNSTILE_HOSTNAMES : '')
      .split(',')
      .map((hostname) => hostname.trim().toLowerCase())
      .filter(Boolean),
  );

  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > 2048 ||
    !secret ||
    expectedHostnames.size === 0
  ) {
    return { ok: false, status: 403, error: 'forbidden' };
  }

  let result: SiteverifyApiResponse;
  try {
    const form = new URLSearchParams({
      secret,
      response: token,
    });
    if (remoteIp) {
      form.set('remoteip', remoteIp);
    }

    const r = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });

    if (!r.ok) {
      return { ok: false, status: 403, error: 'forbidden' };
    }
    result = (await r.json()) as SiteverifyApiResponse;
  } catch {
    return { ok: false, status: 403, error: 'forbidden' };
  }

  const returnedHostname =
    typeof result.hostname === 'string' ? result.hostname.trim().toLowerCase() : '';

  if (
    result.success !== true ||
    result.action !== expectedAction ||
    !returnedHostname ||
    !expectedHostnames.has(returnedHostname)
  ) {
    return { ok: false, status: 403, error: 'forbidden' };
  }

  return { ok: true, hostname: returnedHostname };
}
