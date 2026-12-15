import handler from 'vinext/server/app-router-entry';

declare global {
  interface CacheStorage {
    readonly default: Cache;
  }
}
import {
  matchAiManifestPath,
  serveEdgeAiManifest,
  serveEdgeRobotsTxt,
  serveEdgeSitemapXml,
} from '../lib/aiCrawlerManifests';
import { getHyperdriveBinding } from '../lib/cloudflareEnv';
import { resolveJournalHost } from '../lib/hostRouter';
import { checkOjsInstallProgress, countPendingOjsJobs } from '../lib/ojsHyperdriveRepo';
import { ensurePortalD1Schema } from '../lib/portalD1Repo';
import { extractClientIp, verifyTurnstileToken } from '../lib/turnstileVerify';
import { handleOjsEdgeSsoRoute, injectOjsEdgeAuthFallback } from '../lib/vzOjsSso';
import { handlePortalAuthRoute } from '../lib/vzPortalAuth';
import { handleInternalUserSummary } from '../lib/vzUserSummary';
import { OjsContainer } from './ojs-container';
import { ResourceGateway } from './resource-gateway';

export { OjsContainer, ResourceGateway };

export interface JournalQueueMessage {
  type: 'run-ojs-jobs' | 'create-shortlink';
  targetUrl?: string;
  slugHint?: string;
  triggeredAt: string;
}

const SESSION_COOKIE_REGEX = /(?:^|;\s*)OJSSID=/i;

/**
 * Serves `/public/*` assets and Open-Access PDF galleys directly from Cloudflare R2 + Edge Cache
 * with full HTTP `Range` support so readers and 3D Flipbook viewers never wake the PHP container.
 */
async function serveR2PublicObject(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  r2Key: string,
): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return null;
  }

  const cache = caches.default;
  const rangeHeader = request.headers.get('Range');
  const cacheKey = new Request(request.url, { method: 'GET' });

  if (!rangeHeader && request.method === 'GET') {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  if (request.method === 'HEAD') {
    const head = await env.JOURNAL_R2.head(r2Key);
    if (!head) return null;
    return new Response(null, {
      status: 200,
      headers: {
        'Content-Type': head.httpMetadata?.contentType ?? 'application/octet-stream',
        'Content-Length': String(head.size),
        'Accept-Ranges': 'bytes',
        ETag: head.httpEtag,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
        'X-VZ-Journal-Edge': 'r2-direct',
      },
    });
  }

  const r2Obj = await env.JOURNAL_R2.get(
    r2Key,
    rangeHeader ? { range: request.headers } : undefined,
  );
  if (!r2Obj || !('body' in r2Obj)) {
    return null;
  }

  const headers = new Headers();
  r2Obj.writeHttpMetadata(headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('ETag', r2Obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  headers.set('X-VZ-Journal-Edge', 'r2-direct');

  const isPartial = Boolean(rangeHeader && r2Obj.range);
  if (isPartial && r2Obj.range && 'offset' in r2Obj.range && 'length' in r2Obj.range) {
    const start = r2Obj.range.offset ?? 0;
    const len = r2Obj.range.length ?? r2Obj.size;
    headers.set('Content-Range', `bytes ${start}-${start + len - 1}/${r2Obj.size}`);
    headers.set('Content-Length', String(len));
  } else {
    headers.set('Content-Length', String(r2Obj.size));
  }

  const response = new Response(r2Obj.body, {
    status: isPartial ? 206 : 200,
    headers,
  });

  if (!isPartial && response.status === 200) {
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }

  return response;
}

/**
 * Handles all traffic targeting `ojs.journal.vz.gay` (OJS 3.6 Editorial & Publishing Engine):
 * 1. Serves `/public/*` straight from Cloudflare R2 without waking the container.
 * 2. Caches anonymous guest `GET` HTML responses at the edge (`GUEST_CACHE_TTL_SECONDS`) so crawlers
 *    (Google Scholar, Crossref, Garuda) and readers keep the FrankenPHP container asleep.
 * 3. Proxies authenticated editorial/author/reviewer traffic to `OjsContainer`.
 */
async function handleOjsEngineTraffic(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  canonicalHost: string,
): Promise<Response> {
  const url = new URL(request.url);

  // 0. Edge Cloudflare Turnstile Gate on OJS 3.6 login, register, and lost-password POSTs
  if (request.method === 'POST') {
    let expectedAction: string | null = null;
    if (/\/login\/signIn\/?$/i.test(url.pathname)) {
      expectedAction = 'ojs_login';
    } else if (/\/user\/register(?:User)?\/?$/i.test(url.pathname)) {
      expectedAction = 'ojs_register';
    } else if (/\/login\/requestResetPassword\/?$/i.test(url.pathname)) {
      expectedAction = 'ojs_lost_password';
    }

    if (expectedAction) {
      const formData = await request.clone().formData().catch(() => null);
      const token = formData?.get('cf-turnstile-response');
      const verdict = await verifyTurnstileToken({
        token: typeof token === 'string' ? token : '',
        expectedAction,
        remoteIp: extractClientIp(request.headers),
        env,
      });
      if (!verdict.ok) {
        return new Response('Forbidden: Turnstile security verification failed.', {
          status: 403,
          headers: {
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow, noarchive',
          },
        });
      }
    }
  }

  // 1. Direct R2 public assets (`/public/*`)
  if (url.pathname.startsWith('/public/')) {
    const key = url.pathname.replace(/^\/+/, '');
    const r2Resp = await serveR2PublicObject(request, env, ctx, key);
    if (r2Resp) {
      return r2Resp;
    }
  }

  // 2. Guest HTML Edge Cache for passive readers & scholarly crawlers
  const cookies = request.headers.get('Cookie') ?? '';
  const hasOjsSession = SESSION_COOKIE_REGEX.test(cookies);
  const isCacheableGuestGet =
    request.method === 'GET' &&
    !hasOjsSession &&
    !url.pathname.startsWith('/auth/') &&
    !url.pathname.includes('/login') &&
    !url.pathname.includes('/vzauth') &&
    !url.pathname.includes('/user') &&
    !url.pathname.includes('/submissions') &&
    !url.pathname.includes('/dashboard') &&
    !url.pathname.includes('/workflow') &&
    !url.pathname.includes('/api/v1/');

  const cache = caches.default;
  const guestCacheKey = new Request(`https://${canonicalHost}${url.pathname}${url.search}`, {
    method: 'GET',
  });

  if (isCacheableGuestGet) {
    const hit = await cache.match(guestCacheKey);
    if (hit) {
      const hitHeaders = new Headers(hit.headers);
      hitHeaders.set('X-VZ-OJS-Cache', 'HIT');
      return new Response(hit.body, {
        status: hit.status,
        statusText: hit.statusText,
        headers: hitHeaders,
      });
    }
  }

  // 3. Forward to scale-to-zero OjsContainer Durable Object
  const id = env.OJS_CONTAINER.idFromName('ojs-primary');
  const stub = env.OJS_CONTAINER.get(id);

  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set('X-Forwarded-Host', canonicalHost);
  forwardHeaders.set('X-Forwarded-Proto', 'https');

  const containerRes = await stub.fetch(
    new Request(request.url, {
      method: request.method,
      headers: forwardHeaders,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    }),
  );

  const outHeaders = new Headers(containerRes.headers);
  outHeaders.set('X-VZ-Journal-Host', canonicalHost);
  const isHtmlResponse =
    containerRes.status === 200 &&
    (outHeaders.get('Content-Type') ?? '').includes('text/html');
  if (isHtmlResponse) {
    outHeaders.append('Link', '</llms.txt>; rel="describedby"; type="text/plain"');
  }

  let outgoingResponse = new Response(containerRes.body, {
    status: containerRes.status,
    statusText: containerRes.statusText,
    headers: outHeaders,
  });

  if ((request.method === 'GET' || request.method === 'POST') && isHtmlResponse) {
    outgoingResponse = injectOjsEdgeAuthFallback(
      outgoingResponse,
      url.pathname,
      canonicalHost,
      env,
    );
  }

  if (
    isCacheableGuestGet &&
    containerRes.status === 200 &&
    !outHeaders.has('Set-Cookie') &&
    (outHeaders.get('Content-Type') ?? '').includes('text/html')
  ) {
    const ttl = Math.max(
      15,
      Number.parseInt(env.GUEST_CACHE_TTL_SECONDS ?? '45', 10) || 45,
    );
    const cacheHeaders = new Headers(outgoingResponse.headers);
    cacheHeaders.set('Cache-Control', `public, max-age=${ttl}, s-maxage=${ttl}`);
    cacheHeaders.set('X-VZ-OJS-Cache', 'MISS');
    const cacheableResponse = new Response(outgoingResponse.body, {
      status: outgoingResponse.status,
      statusText: outgoingResponse.statusText,
      headers: cacheHeaders,
    });
    ctx.waitUntil(cache.put(guestCacheKey, cacheableResponse.clone()));
    return cacheableResponse;
  }

  return outgoingResponse;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const incomingUrl = new URL(request.url);

    // Internal strictly read-only summary endpoint for myaccount.vz.gay (`vzdashboard`)
    if (incomingUrl.pathname === '/internal/v1/user-summary') {
      return handleInternalUserSummary(request, env);
    }

    // Block internal repo `/docs` paths & `.php.txt` reference files from live serving/indexing
    if (
      incomingUrl.pathname === '/docs' ||
      incomingUrl.pathname.startsWith('/docs/') ||
      incomingUrl.pathname.toLowerCase().endsWith('.php.txt')
    ) {
      return new Response('Not Found', {
        status: 404,
        headers: {
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'Cache-Control': 'no-store',
        },
      });
    }

    const isLocalEdgeHost =
      incomingUrl.hostname === 'localhost' || incomingUrl.hostname === '127.0.0.1';
    const rawHost = isLocalEdgeHost
      ? request.headers.get('host') || incomingUrl.hostname
      : incomingUrl.hostname;

    const route = resolveJournalHost(rawHost, incomingUrl.pathname, incomingUrl.search);

    // 0b. Edge OAuth/OIDC Callback & Login on `ojs.jurnal.<apex>` before alias redirect
    if (
      route.role === 'ojs-alias' &&
      (incomingUrl.pathname === '/auth/callback' ||
        incomingUrl.pathname === '/auth/login' ||
        incomingUrl.pathname === '/auth/logout')
    ) {
      const aliasSsoRes = await handleOjsEdgeSsoRoute(request, env, route);
      if (aliasSsoRes) return aliasSsoRes;
    }

    // 1. Canonical 301 Redirect for `ojs.jurnal.<apex>` -> `ojs.journal.<apex>`
    if (route.role === 'ojs-alias' && route.redirectToUrl) {
      return Response.redirect(route.redirectToUrl, 301);
    }

    // 1b. AI Crawler Manifests (`/llms`, `/llms.txt`, `/llms-full`, `/llms-full.txt`, `/llvm`, `/llvm.txt`, `/llvm-full`, `/llvm-full.txt`),
    //     `/robots.txt`, and `/sitemap.xml` served straight from edge on BOTH `journal.<apex>` and `ojs.journal.<apex>`
    const aiMatch = matchAiManifestPath(incomingUrl.pathname);
    if (aiMatch && (request.method === 'GET' || request.method === 'HEAD')) {
      return serveEdgeAiManifest(request, env, route, aiMatch);
    }
    if (incomingUrl.pathname === '/robots.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
      return serveEdgeRobotsTxt(request, route);
    }
    if (incomingUrl.pathname === '/sitemap.xml' && (request.method === 'GET' || request.method === 'HEAD')) {
      return serveEdgeSitemapXml(request, env, route);
    }

    // 2. OJS 3.6 Engine Subdomain (`ojs.journal.<apex>`) or local `/__ojs/*` debug prefix
    if (route.role === 'ojs' || incomingUrl.pathname.startsWith('/__ojs/')) {
      if (route.role === 'ojs' && incomingUrl.pathname === '/__ojs_install_status') {
        const installedRaw = String(
          (env as unknown as Record<string, unknown>).OJS_INSTALLED ?? '',
        )
          .trim()
          .toLowerCase();
        if (!['off', '0', 'false', 'no'].includes(installedRaw)) {
          return new Response('Not Found', {
            status: 404,
            headers: { 'Cache-Control': 'no-store' },
          });
        }
        const progress = await checkOjsInstallProgress(
          getHyperdriveBinding(env, 'HYPERDRIVE_FRESH') ??
            getHyperdriveBinding(env, 'HYPERDRIVE'),
        );
        return Response.json(
          { ok: true, ...progress },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      }
      if (route.role === 'ojs') {
        const ojsSsoRes = await handleOjsEdgeSsoRoute(request, env, route);
        if (ojsSsoRes) {
          return ojsSsoRes;
        }
      }
      if (incomingUrl.pathname.startsWith('/__ojs/')) {
        const rewritten = new URL(request.url);
        rewritten.pathname = incomingUrl.pathname.replace(/^\/__ojs/, '') || '/';
        return handleOjsEngineTraffic(
          new Request(rewritten.toString(), request),
          env,
          ctx,
          route.ojsHost,
        );
      }
      return handleOjsEngineTraffic(request, env, ctx, route.canonicalHost);
    }

    // 3. Portal OIDC PKCE Authentication (`/auth/login`, `/auth/callback`, `/auth/logout`, `/api/auth/session`)
    const portalAuthResponse = await handlePortalAuthRoute(request, env, route.normalizedHost);
    if (portalAuthResponse) {
      return portalAuthResponse;
    }

    // 3b. Portal Subdomains (`journal.<apex>` & `jurnal.<apex>`) -> vinext App Router
    if (env.JOURNAL_PORTAL_DB) {
      ctx.waitUntil(ensurePortalD1Schema(env.JOURNAL_PORTAL_DB).catch(() => undefined));
    }

    const portalHeaders = new Headers(request.headers);
    portalHeaders.set('x-vz-original-host', route.normalizedHost);
    portalHeaders.set('x-vz-portal-host', route.portalHost);
    portalHeaders.set('x-vz-host-role', route.role);

    const portalRequest = new Request(request, {
      headers: portalHeaders,
    });

    const response = await handler.fetch(
      portalRequest,
      env as unknown as { ASSETS?: { fetch(req: Request): Promise<Response> } },
      ctx as unknown as Parameters<typeof handler.fetch>[2],
    );

    const outHeaders = new Headers(response.headers);
    outHeaders.set('X-VZ-Portal-Host', route.portalHost);
    outHeaders.set('X-VZ-Served-By', 'vzjournal-vinext-edge');
    if (
      response.status === 200 &&
      (outHeaders.get('Content-Type') ?? '').includes('text/html')
    ) {
      outHeaders.append('Link', '</llms.txt>; rel="describedby"; type="text/plain"');
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: outHeaders,
    });
  },

  /**
   * Smart Cron Trigger (every 5 minutes):
   * Queries `SELECT COUNT(*) FROM jobs` directly via `HYPERDRIVE_FRESH` without waking the PHP container!
   * Only enqueues a container job run when background OJS work actually exists.
   */
  async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    const pendingJobs = await countPendingOjsJobs(getHyperdriveBinding(env, 'HYPERDRIVE_FRESH'));
    console.log(
      JSON.stringify({
        message: 'smart_cron_checked_ojs_jobs',
        pendingJobs,
      }),
    );

    if (pendingJobs > 0) {
      await env.JOURNAL_QUEUE.send({
        type: 'run-ojs-jobs',
        triggeredAt: new Date().toISOString(),
      } satisfies JournalQueueMessage);
    }
  },

  /**
   * Cloudflare Queues Consumer (`vzjournal-jobs`):
   * Processes queued OJS background runs & ecosystem `imy.li` shortlink tasks asynchronously.
   */
  async queue(batch: MessageBatch<JournalQueueMessage>, env: Env): Promise<void> {
    let shouldWakeOjsRunner = false;

    for (const msg of batch.messages) {
      const body = msg.body;
      if (body?.type === 'run-ojs-jobs') {
        shouldWakeOjsRunner = true;
        msg.ack();
        continue;
      }

      if (body?.type === 'create-shortlink' && body.targetUrl && env.VZLINKS_SERVICE) {
        try {
          await env.VZLINKS_SERVICE.fetch('https://links.vz.gay/api/shorten', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: body.targetUrl,
              slug: body.slugHint,
              domain: env.VZ_SHORTLINK_DOMAIN ?? 'imy.li',
            }),
          });
          msg.ack();
        } catch {
          msg.retry();
        }
        continue;
      }

      msg.ack();
    }

    if (shouldWakeOjsRunner) {
      const id = env.OJS_CONTAINER.idFromName('ojs-primary');
      const stub = env.OJS_CONTAINER.get(id);
      const res = await stub.fetch('https://ojs.journal.vz.gay/_cf_internal/run-jobs', {
        method: 'POST',
      });
      await res.body?.cancel();
      console.log(
        JSON.stringify({
          message: 'ojs_background_jobs_executed',
          status: res.status,
        }),
      );
    }
  },
} satisfies ExportedHandler<Env, JournalQueueMessage>;
