import { WorkerEntrypoint } from 'cloudflare:workers';
import { timingSafeEquals } from './security';

export interface GatewayProps {
  internalSecret?: string;
}

interface EmailSendPayload {
  from: string;
  to: string[];
  subject: string;
  text?: string;
  html?: string;
}

/**
 * Zero-credential Cloudflare Resource Gateway invoked via Container outbound HTTP interception
 * (`http://cf-bindings.internal`). Gives FrankenPHP OJS 3.6 direct access to R2, KV, Queues, and Workers AI.
 */
export class ResourceGateway extends WorkerEntrypoint<Env, GatewayProps> {
  async fetch(request: Request): Promise<Response> {
    const expectedSecret = this.ctx.props?.internalSecret;
    if (expectedSecret) {
      const provided = request.headers.get('X-CF-Internal-Secret') ?? '';
      if (!(await timingSafeEquals(expectedSecret, provided))) {
        return Response.json(
          { success: false, error: 'Unauthorized ResourceGateway call' },
          { status: 403 },
        );
      }
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // --- 1. Cloudflare KV (Stateless OJS Sessions & Cache) ---
      if (path.startsWith('/kv/')) {
        const key = decodeURIComponent(path.slice('/kv/'.length));
        if (request.method === 'GET') {
          const val = await this.env.JOURNAL_KV.get(key);
          if (val === null) return new Response('Not Found', { status: 404 });
          return new Response(val, { status: 200 });
        }
        if (request.method === 'PUT') {
          const ttlParam = url.searchParams.get('ttl');
          const parsedTtl = ttlParam ? Number.parseInt(ttlParam, 10) : NaN;
          const expirationTtl = Number.isFinite(parsedTtl) ? Math.max(60, parsedTtl) : undefined;
          const value = await request.text();
          await this.env.JOURNAL_KV.put(
            key,
            value,
            expirationTtl ? { expirationTtl } : undefined,
          );
          return new Response('OK', { status: 200 });
        }
        if (request.method === 'DELETE') {
          await this.env.JOURNAL_KV.delete(key);
          return new Response('OK', { status: 200 });
        }
      }

      if (path === '/kv-flush' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as { prefix?: string };
        const prefix = body.prefix ?? 'ojs:cache:';
        let cursor: string | undefined;
        do {
          const listed = await this.env.JOURNAL_KV.list({ prefix, cursor });
          await Promise.all(listed.keys.map((k) => this.env.JOURNAL_KV.delete(k.name)));
          cursor = listed.list_complete ? undefined : listed.cursor;
        } while (cursor);
        return Response.json({ success: true });
      }

      // --- 2. Cloudflare R2 (`public/*` assets & `private/*` manuscripts/galleys) ---
      if (path === '/r2/list' && request.method === 'GET') {
        const prefix = url.searchParams.get('prefix') ?? '';
        const objects: Array<{
          key: string;
          size: number;
          uploaded: number;
          contentType: string;
        }> = [];
        let cursor: string | undefined;
        do {
          const listed = await this.env.JOURNAL_R2.list({ prefix, cursor });
          for (const obj of listed.objects) {
            objects.push({
              key: obj.key,
              size: obj.size,
              uploaded: Math.floor(obj.uploaded.getTime() / 1000),
              contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
            });
          }
          cursor = listed.truncated ? listed.cursor : undefined;
        } while (cursor);
        return Response.json({ success: true, objects });
      }

      if (path.startsWith('/r2/object/')) {
        const key = path
          .slice('/r2/object/'.length)
          .split('/')
          .map(decodeURIComponent)
          .join('/');

        if (request.method === 'HEAD') {
          const head = await this.env.JOURNAL_R2.head(key);
          if (!head) return new Response(null, { status: 404 });
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Length': String(head.size),
              'Content-Type': head.httpMetadata?.contentType ?? 'application/octet-stream',
              'X-R2-Uploaded': String(Math.floor(head.uploaded.getTime() / 1000)),
            },
          });
        }

        if (request.method === 'GET') {
          const obj = await this.env.JOURNAL_R2.get(key);
          if (!obj) return new Response('Not Found', { status: 404 });
          // Stream directly without buffering unbounded objects into Worker memory
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Length': String(obj.size),
              'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
              'X-R2-Uploaded': String(Math.floor(obj.uploaded.getTime() / 1000)),
            },
          });
        }

        if (request.method === 'PUT') {
          const contentType =
            request.headers.get('Content-Type') ?? 'application/octet-stream';
          await this.env.JOURNAL_R2.put(key, request.body, {
            httpMetadata: { contentType },
          });
          return Response.json({ success: true, key });
        }

        if (request.method === 'DELETE') {
          await this.env.JOURNAL_R2.delete(key);
          return Response.json({ success: true, key });
        }
      }

      // --- 3. Cloudflare Queues Producer ---
      if (path === '/queue/send' && request.method === 'POST') {
        const payload = await request.json();
        await this.env.JOURNAL_QUEUE.send(payload);
        return Response.json({ success: true });
      }

      // --- 4. Transactional Email Dispatch (Resend API if configured) ---
      if (path === '/email/send' && request.method === 'POST') {
        const payload = (await request.json()) as EmailSendPayload;
        const resendKey = (this.env as unknown as Record<string, unknown>).RESEND_API_KEY;
        if (typeof resendKey === 'string' && resendKey.length > 0) {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: payload.from || 'VZ Journal <noreply@journal.vz.gay>',
              to: payload.to,
              subject: payload.subject,
              text: payload.text,
              html: payload.html,
            }),
          });
          return Response.json({ success: res.ok, status: res.status });
        }
        console.log(
          JSON.stringify({
            message: 'ojs_email_logged',
            to: payload.to,
            subject: payload.subject,
          }),
        );
        return Response.json({ success: true, mode: 'logged' });
      }

      return Response.json({ success: false, error: `Unknown route: ${path}` }, { status: 404 });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error(
        JSON.stringify({
          message: 'resource_gateway_error',
          path,
          error: errorMsg,
        }),
      );
      return Response.json({ success: false, error: errorMsg }, { status: 500 });
    }
  }
}
