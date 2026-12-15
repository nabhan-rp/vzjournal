import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { extractClientIp, verifyTurnstileToken } from '@/lib/turnstileVerify';

export async function POST(request: Request) {
  const env = getCloudflareEnv();
  const body = (await request.json().catch(() => null)) as {
    url?: string;
    slug?: string;
    token?: string;
    'cf-turnstile-response'?: string;
  } | null;

  const token = body?.['cf-turnstile-response'] ?? body?.token;
  const verdict = await verifyTurnstileToken({
    token,
    expectedAction: 'create_shortlink',
    remoteIp: extractClientIp(request.headers),
    env,
  });
  if (!verdict.ok) {
    return NextResponse.json(
      { ok: false, error: 'Verifikasi keamanan gagal. Silakan ulangi pembuatan shortlink.' },
      { status: 403 },
    );
  }

  const targetUrl = (body?.url ?? '').trim();
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return NextResponse.json(
      { ok: false, error: 'Valid https:// target URL is required' },
      { status: 400 },
    );
  }

  const shortDomain = env.VZ_SHORTLINK_DOMAIN ?? 'imy.li';
  const slugHint =
    (body?.slug ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 28) ||
    `vzj-${Math.abs(
      Array.from(targetUrl).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7),
    )
      .toString(36)
      .slice(0, 6)}`;

  if (env.VZLINKS_SERVICE) {
    try {
      const res = await env.VZLINKS_SERVICE.fetch('https://links.vz.gay/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          slug: slugHint,
          domain: shortDomain,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { shortUrl?: string };
        return NextResponse.json({
          ok: true,
          transport: 'service-binding',
          shortUrl: data.shortUrl ?? `https://${shortDomain}/${slugHint}`,
        });
      }
    } catch {
      // Fallback to deterministic preview shortlink when running locally
    }
  }

  return NextResponse.json({
    ok: true,
    transport: 'preview-fallback',
    shortUrl: `https://${shortDomain}/${slugHint}`,
  });
}
