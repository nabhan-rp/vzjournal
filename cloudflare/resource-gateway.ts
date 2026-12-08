import { WorkerEntrypoint } from 'cloudflare:workers';
import { timingSafeEquals } from './security';

export interface GatewayProps {
  internalSecret?: string;
}

type AddressInput = string | { email: string; name?: string };

interface ParsedAddress {
  email: string;
  name?: string;
}

interface EmailAttachmentPayload {
  name: string;
  content: string;
}

interface EmailSendPayload {
  from?: AddressInput;
  fromName?: string;
  to: AddressInput[];
  cc?: AddressInput[];
  bcc?: AddressInput[];
  replyTo?: AddressInput;
  subject: string;
  text?: string;
  html?: string;
  messageId?: string;
  attachments?: EmailAttachmentPayload[];
}

type BrevoKeyFormatStatus = 'v3_ready' | 'mcp_base64_extracted' | 'mcp_token_warning' | 'missing';

function inspectBrevoApiKey(raw?: unknown): {
  apiKey: string | null;
  keyFormat: BrevoKeyFormatStatus;
} {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return { apiKey: null, keyFormat: 'missing' };
  }
  if (trimmed.startsWith('xkeysib-')) {
    return { apiKey: trimmed, keyFormat: 'v3_ready' };
  }
  // Brevo MCP tokens are frequently Base64-encoded JSON (`eyJ...==`). Extract embedded `xkeysib-` safely.
  if (trimmed.startsWith('eyJ') || trimmed.endsWith('=')) {
    try {
      const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
      const decoded = atob(normalized);
      const parsed = JSON.parse(decoded) as Record<string, unknown>;
      const candidateKeys = [parsed?.api_key, parsed?.apiKey, parsed?.key, parsed?.v3_api_key];
      for (const candidate of candidateKeys) {
        if (typeof candidate === 'string' && candidate.trim().startsWith('xkeysib-')) {
          return {
            apiKey: candidate.trim(),
            keyFormat: 'mcp_base64_extracted',
          };
        }
      }
      return { apiKey: trimmed, keyFormat: 'mcp_token_warning' };
    } catch {
      // Fallback to raw trimmed value below
    }
  }
  return { apiKey: trimmed, keyFormat: 'v3_ready' };
}

function parseAddress(input?: AddressInput | null): ParsedAddress | null {
  if (!input) return null;
  if (typeof input === 'object') {
    const email = (input.email ?? '').trim();
    if (!email || !email.includes('@')) return null;
    const name = input.name?.trim();
    return name ? { email, name } : { email };
  }
  const raw = input.trim();
  if (!raw) return null;
  const angleMatch = raw.match(/^(.*)<([^<>@\s]+@[^<>@\s]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim();
    return rawName ? { email, name: rawName } : { email };
  }
  if (raw.includes('@')) {
    return { email: raw };
  }
  return null;
}

function parseAddressList(list?: AddressInput[]): ParsedAddress[] {
  if (!Array.isArray(list)) return [];
  const parsed: ParsedAddress[] = [];
  for (const item of list) {
    const addr = parseAddress(item);
    if (addr) parsed.push(addr);
  }
  return parsed;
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

      // --- 4. Transactional Email Dispatch (Brevo v3 API matching vzmail, or Resend fallback) ---
      if (path === '/email/send' && request.method === 'POST') {
        const payload = (await request.json()) as EmailSendPayload;
        const envRecord = this.env as unknown as Record<string, unknown>;
        const brevoInfo = inspectBrevoApiKey(envRecord.BREVO_API_KEY);
        const toList = parseAddressList(payload.to);

        if (toList.length === 0) {
          return Response.json(
            { success: false, error: 'Missing valid recipient address (`to`).' },
            { status: 400 },
          );
        }

        if (brevoInfo.apiKey) {
          const verifiedFromEmail =
            (typeof envRecord.OJS_EMAIL_FROM === 'string' && envRecord.OJS_EMAIL_FROM.trim()) ||
            'noreply@imy.li';
          const defaultFromName =
            (typeof envRecord.OJS_EMAIL_FROM_NAME === 'string' &&
              envRecord.OJS_EMAIL_FROM_NAME.trim()) ||
            'VZ Journal';

          const parsedPayloadFrom = parseAddress(payload.from);
          const senderName =
            payload.fromName?.trim() || parsedPayloadFrom?.name || defaultFromName;

          const parsedReplyTo =
            parseAddress(payload.replyTo) ??
            (parsedPayloadFrom &&
            parsedPayloadFrom.email.toLowerCase() !== verifiedFromEmail.toLowerCase()
              ? parsedPayloadFrom
              : null);

          const ccList = parseAddressList(payload.cc);
          const bccList = parseAddressList(payload.bcc);
          const textContent = payload.text?.trim() || '';
          const htmlContent = payload.html?.trim() || '';

          const brevoBody: Record<string, unknown> = {
            sender: {
              name: senderName,
              email: verifiedFromEmail,
            },
            to: toList,
            subject: payload.subject || '(No Subject)',
            textContent: textContent || (htmlContent ? undefined : '(No content)'),
          };

          if (htmlContent) {
            brevoBody.htmlContent = htmlContent;
          }
          if (!brevoBody.textContent && !brevoBody.htmlContent) {
            brevoBody.textContent = '(No content)';
          }
          if (ccList.length > 0) {
            brevoBody.cc = ccList;
          }
          if (bccList.length > 0) {
            brevoBody.bcc = bccList;
          }
          if (parsedReplyTo) {
            brevoBody.replyTo = parsedReplyTo;
          }
          if (payload.messageId?.trim()) {
            brevoBody.headers = { 'Message-ID': payload.messageId.trim() };
          }
          if (Array.isArray(payload.attachments) && payload.attachments.length > 0) {
            brevoBody.attachment = payload.attachments
              .filter((att) => att?.name && att?.content)
              .map((att) => ({
                name: att.name,
                content: att.content,
              }));
          }

          const res = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'api-key': brevoInfo.apiKey,
            },
            body: JSON.stringify(brevoBody),
          });

          if (!res.ok) {
            const errBody = (await res.json().catch(() => null)) as {
              message?: string;
              code?: string;
            } | null;
            const errorMsg =
              (res.status === 401 || res.status === 403) &&
              brevoInfo.keyFormat === 'mcp_token_warning'
                ? `Brevo rejected auth (HTTP ${res.status}): BREVO_API_KEY appears to be an MCP token rather than a v3 API key (xkeysib-...).`
                : errBody?.message || `Brevo API rejected email (HTTP ${res.status}).`;

            console.error(
              JSON.stringify({
                message: 'ojs_email_brevo_error',
                status: res.status,
                error: errorMsg,
              }),
            );
            return Response.json(
              { success: false, status: res.status, provider: 'brevo', error: errorMsg },
              { status: res.status },
            );
          }

          return Response.json({ success: true, status: res.status, provider: 'brevo' });
        }

        const resendKey = envRecord.RESEND_API_KEY;
        if (typeof resendKey === 'string' && resendKey.length > 0) {
          const parsedFrom = parseAddress(payload.from);
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: parsedFrom
                ? parsedFrom.name
                  ? `${parsedFrom.name} <${parsedFrom.email}>`
                  : parsedFrom.email
                : 'VZ Journal <noreply@journal.vz.gay>',
              to: toList.map((a) => a.email),
              subject: payload.subject,
              text: payload.text,
              html: payload.html,
            }),
          });
          return Response.json({ success: res.ok, status: res.status, provider: 'resend' });
        }
        console.log(
          JSON.stringify({
            message: 'ojs_email_logged',
            to: toList.map((a) => a.email),
            subject: payload.subject,
          }),
        );
        return Response.json({ success: true, mode: 'logged' });
      }

      // --- 5. Structured PHP Runtime Error Reporting ---
      if (path === '/log/error' && request.method === 'POST') {
        const errPayload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        console.error(
          JSON.stringify({
            message: 'ojs_php_error',
            ...errPayload,
          }),
        );
        return Response.json({ success: true });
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
