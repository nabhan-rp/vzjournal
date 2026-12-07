import { NextResponse, type NextRequest } from 'next/server';
import { resolveJournalHost } from './lib/hostRouter';

const AI_CRAWLER_ALIASES: Record<string, string> = {
  '/llms': '/llms.txt',
  '/llms-full': '/llms-full.txt',
  '/rss': '/feed.xml',
  '/rss.xml': '/feed.xml',
  '/atom.xml': '/feed.xml',
};

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === '/docs' || pathname.startsWith('/docs/')) {
    return NextResponse.json(
      { ok: false, error: 'Not Found' },
      {
        status: 404,
        headers: {
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'Cache-Control': 'no-store',
        },
      },
    );
  }

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/assets') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const rawHost =
    request.headers.get('x-vz-original-host') ||
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    'journal.vz.gay';

  const route = resolveJournalHost(rawHost, pathname, search);

  if (route.role === 'ojs-alias' && route.redirectToUrl) {
    return NextResponse.redirect(route.redirectToUrl, 301);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-vz-original-host', route.normalizedHost);
  requestHeaders.set('x-vz-portal-host', route.canonicalHost);
  requestHeaders.set('x-vz-host-role', route.role);

  const aliasTarget = AI_CRAWLER_ALIASES[pathname];
  if (aliasTarget) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = aliasTarget;
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
