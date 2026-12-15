import { DurableObject } from 'cloudflare:workers';
import { getHyperdriveBinding } from '../lib/cloudflareEnv';
import type { GatewayProps } from './resource-gateway';

interface ContainerBridgeApi {
  running: boolean;
  start(options?: { enableInternet?: boolean; env?: Record<string, string> }): void;
  destroy(): Promise<void>;
  getTcpPort(port: number): { fetch(input: Request | string, init?: RequestInit): Promise<Response> };
  setInactivityTimeout?: (durationMs: number) => Promise<void>;
  interceptOutboundHttp?: (host: string, entrypoint: unknown) => Promise<void>;
}

interface ContainerExportsContext {
  exports?: {
    ResourceGateway?: (opts: { props: GatewayProps }) => unknown;
  };
}

/**
 * Cloudflare Containers Durable Object managing the scale-to-zero FrankenPHP + OJS 3.6.0.0 runtime.
 * Injects MySQL & SSO secrets in-memory and registers outbound HTTP interception to `ResourceGateway`.
 */
export class OjsContainer extends DurableObject<Env> {
  private startupPromise: Promise<void> | null = null;
  private ready = false;
  private internalSecret: string | null = null;
  private activeRequests = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);

    const container = this.getContainer();
    if (container?.running) {
      void ctx.blockConcurrencyWhile(async () => {
        const storedSecret = await ctx.storage.get<string>('internalSecret');
        if (storedSecret) {
          this.internalSecret = storedSecret;
        }
        await this.applyInactivityTimeout(container);
      });
    }
  }

  private getContainer(): ContainerBridgeApi | undefined {
    return this.ctx.container as ContainerBridgeApi | undefined;
  }

  private getSleepAfterMs(): number {
    const raw = Number.parseInt(this.env.CONTAINER_SLEEP_AFTER_SECONDS ?? '120', 10);
    return Math.max(30, Number.isFinite(raw) ? raw : 120) * 1000;
  }

  private async applyInactivityTimeout(
    container: ContainerBridgeApi,
    customDurationMs?: number,
  ): Promise<void> {
    if (typeof container.setInactivityTimeout === 'function') {
      const targetMs =
        customDurationMs ??
        (this.activeRequests > 0
          ? Math.max(600_000, this.getSleepAfterMs())
          : this.getSleepAfterMs());
      try {
        await container.setInactivityTimeout(targetMs);
      } catch {
        if (!container.running) {
          this.ready = false;
        }
      }
    }
  }

  private async registerGatewayIntercept(
    container: ContainerBridgeApi,
    internalSecret: string,
  ): Promise<void> {
    const ctxWithExports = this.ctx as DurableObjectState & ContainerExportsContext;
    if (
      ctxWithExports.exports?.ResourceGateway &&
      typeof container.interceptOutboundHttp === 'function'
    ) {
      await container.interceptOutboundHttp(
        'cf-bindings.internal',
        ctxWithExports.exports.ResourceGateway({ props: { internalSecret } }),
      );
    }
  }

  private readSecretString(key: string): string | undefined {
    const record = this.env as unknown as Record<string, unknown>;
    const val = record[key];
    return typeof val === 'string' && val.length > 0 ? val : undefined;
  }

  private buildRuntimeEnv(internalSecret: string): Record<string, string> {
    const hd = getHyperdriveBinding(this.env, 'HYPERDRIVE');
    const hasEmailProvider = Boolean(
      this.readSecretString('BREVO_API_KEY') ?? this.readSecretString('RESEND_API_KEY'),
    );
    const containerEnv: Record<string, string> = {
      CF_BINDINGS_MODE: 'gateway',
      CF_BINDINGS_GATEWAY_URL: 'http://cf-bindings.internal',
      CF_INTERNAL_SECRET: internalSecret,
      APP_OJS_URL: this.env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
      APP_PORTAL_URL: this.env.APP_PORTAL_URL ?? 'https://journal.vz.gay',
      AUTH0_DOMAIN: this.env.AUTH0_DOMAIN ?? 'accounts.vz.gay',
      AUTH0_CLIENT_ID: this.env.AUTH0_CLIENT_ID ?? '',
      AUTH0_BUTTON_LABEL: this.env.AUTH0_BUTTON_LABEL ?? 'Masuk dengan Akun VZ',
      VZ_ACCOUNTS_ISSUER:
        this.readSecretString('VZ_ACCOUNTS_ISSUER') ??
        this.env.VZ_ACCOUNTS_ISSUER ??
        'https://accounts.vz.gay',
      VZ_MYACCOUNT_URL:
        this.readSecretString('VZ_MYACCOUNT_URL') ??
        this.env.VZ_MYACCOUNT_URL ??
        'https://myaccount.vz.gay',
      VZ_OIDC_CLIENT_ID:
        this.readSecretString('VZ_OIDC_CLIENT_ID') ??
        this.env.VZ_OIDC_CLIENT_ID ??
        'vzjournal',
      TURNSTILE_SITE_KEY:
        this.readSecretString('TURNSTILE_SITE_KEY') ??
        this.env.TURNSTILE_SITE_KEY ??
        '0x4AAAAAAGWaOorjmzmCqhEP',
      OJS_EMAIL_ENABLED: hasEmailProvider ? 'true' : 'false',
      OJS_EMAIL_FROM:
        this.readSecretString('OJS_EMAIL_FROM') ??
        this.env.OJS_EMAIL_FROM ??
        'noreply@imy.li',
      OJS_EMAIL_FROM_NAME:
        this.readSecretString('OJS_EMAIL_FROM_NAME') ??
        this.env.OJS_EMAIL_FROM_NAME ??
        'VZ Journal',
      OJS_DB_HOST: this.readSecretString('OJS_DB_HOST') ?? '127.0.0.1',
      OJS_DB_PORT: this.readSecretString('OJS_DB_PORT') ?? '3306',
      OJS_DB_NAME:
        this.readSecretString('OJS_DB_NAME') ??
        hd?.database ??
        'vzjournal_ojs',
      OJS_DB_USER:
        this.readSecretString('OJS_DB_USER') ?? hd?.user ?? 'ojs',
      OJS_DB_PASSWORD: this.readSecretString('OJS_DB_PASSWORD') ?? '',
      OJS_DB_SSL: this.readSecretString('OJS_DB_SSL') ?? 'true',
      OJS_INSTALLED: this.readSecretString('OJS_INSTALLED') ?? 'On',
    };

    const optionalSecrets = [
      'SESSION_SECRET',
      'OJS_APP_KEY',
      'OJS_SALT',
      'OJS_API_KEY_SECRET',
      'AUTH0_CLIENT_SECRET',
      'VZ_OIDC_CLIENT_SECRET',
    ];
    for (const secretName of optionalSecrets) {
      const val = this.readSecretString(secretName);
      if (val) {
        containerEnv[secretName] = val;
      }
    }

    return containerEnv;
  }

  private async computeEnvFingerprint(): Promise<string> {
    const sample = this.buildRuntimeEnv('fingerprint');
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(JSON.stringify(sample)),
    );
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  private async ensureRunning(): Promise<string> {
    const container = this.getContainer();
    if (!container) {
      throw new Error(
        'Cloudflare Container runtime is not attached to OjsContainer Durable Object.',
      );
    }

    if (!container.running || !this.ready || !this.internalSecret) {
      if (!this.startupPromise) {
        this.startupPromise = this.bootAndWait(container).finally(() => {
          this.startupPromise = null;
        });
      }
      await this.startupPromise;
    }

    const sleepAfterMs = this.getSleepAfterMs();
    await Promise.all([
      this.applyInactivityTimeout(container),
      this.ctx.storage.setAlarm(Date.now() + sleepAfterMs),
    ]);

    return this.internalSecret!;
  }

  private async bootAndWait(container: ContainerBridgeApi): Promise<void> {
    const desiredFingerprint = await this.computeEnvFingerprint();

    if (container.running) {
      const [storedSecret, storedFingerprint] = await Promise.all([
        this.internalSecret
          ? Promise.resolve(this.internalSecret)
          : this.ctx.storage.get<string>('internalSecret'),
        this.ctx.storage.get<string>('envFingerprint'),
      ]);

      if (!storedSecret || storedFingerprint !== desiredFingerprint) {
        this.ready = false;
        this.internalSecret = null;
        await container.destroy();
      } else {
        this.internalSecret = storedSecret;
      }
    }

    if (!container.running) {
      this.ready = false;
      const internalSecret = crypto.randomUUID();
      this.internalSecret = internalSecret;
      await Promise.all([
        this.ctx.storage.put('internalSecret', internalSecret),
        this.ctx.storage.put('envFingerprint', desiredFingerprint),
      ]);

      await this.registerGatewayIntercept(container, internalSecret);
      container.start({
        enableInternet: true,
        env: this.buildRuntimeEnv(internalSecret),
      });
      await this.applyInactivityTimeout(container);

      console.log(
        JSON.stringify({
          message: 'ojs_container_starting',
          sleepAfterMs: this.getSleepAfterMs(),
        }),
      );
    } else if (this.internalSecret) {
      await this.registerGatewayIntercept(container, this.internalSecret);
      await this.applyInactivityTimeout(container);
    }

    if (!this.ready) {
      try {
        await this.waitForHealth(container);
        this.ready = true;
      } catch (err) {
        this.ready = false;
        try {
          await container.destroy();
        } catch {
          // Ignore destroy failure during recovery
        }
        throw err;
      }
    }
  }

  private async waitForHealth(container: ContainerBridgeApi): Promise<void> {
    const port = container.getTcpPort(8080);
    let lastStatus: number | null = null;
    let lastError: string | null = null;
    for (let attempt = 0; attempt < 90; attempt++) {
      try {
        const res = await port.fetch('http://127.0.0.1:8080/_cf_internal/health', {
          signal: AbortSignal.timeout(1500),
        });
        lastStatus = res.status;
        await res.body?.cancel();
        if (res.ok) return;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const diag = [
      lastStatus !== null ? `lastStatus=${lastStatus}` : null,
      lastError ? `lastError=${lastError}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    throw new Error(
      `Timed out waiting for OJS 3.6 FrankenPHP container on port 8080${diag ? ` (${diag})` : ''}.`,
    );
  }

  async alarm(): Promise<void> {
    if (this.activeRequests > 0) {
      await this.ctx.storage.setAlarm(Date.now() + this.getSleepAfterMs());
      return;
    }
    const container = this.getContainer();
    if (container && container.running) {
      console.log(JSON.stringify({ message: 'ojs_container_sleeping_idle' }));
      this.ready = false;
      await container.destroy();
    }
  }

  private isTransientStopError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    return (
      msg.includes('not running') ||
      msg.includes('just exited') ||
      msg.includes('container exited') ||
      msg.includes('connection refused') ||
      msg.includes('network connection lost') ||
      msg.includes('disconnected')
    );
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const originalProto = (
      request.headers.get('X-Forwarded-Proto') || url.protocol.replace(':', '')
    ).toLowerCase();
    const originalHost = request.headers.get('X-Forwarded-Host') || url.host;
    const isIdempotent = request.method === 'GET' || request.method === 'HEAD';

    for (let attempt = 0; attempt < 2; attempt++) {
      let bodySent = false;
      try {
        const secret = await this.ensureRunning();
        const headers = new Headers(request.headers);
        headers.set('Host', originalHost);
        headers.set('X-Forwarded-Host', originalHost);
        headers.set('X-Forwarded-Proto', originalProto);
        if (url.pathname.startsWith('/_cf_internal/')) {
          headers.set('X-CF-Internal-Secret', secret);
        }

        const containerUrl = new URL(request.url);
        containerUrl.protocol = 'http:';

        const forwardReq = new Request(containerUrl.toString(), {
          method: request.method,
          headers,
          body: isIdempotent ? undefined : request.body,
          redirect: 'manual',
        });

        bodySent = !isIdempotent;
        const container = this.getContainer();
        if (!container) {
          throw new Error('Container handle unavailable');
        }
        const isInstallPost =
          request.method === 'POST' && url.pathname.endsWith('/install/install');
        this.activeRequests++;
        await this.applyInactivityTimeout(container, isInstallPost ? 600_000 : undefined);
        await this.ctx.storage
          .setAlarm(Date.now() + (isInstallPost ? 600_000 : Math.max(300_000, this.getSleepAfterMs())))
          .catch(() => undefined);

        let returnedDirectly = false;
        const rawFetchPromise = container.getTcpPort(8080).fetch(forwardReq);
        const trackedPromise = rawFetchPromise.finally(async () => {
          this.activeRequests = Math.max(0, this.activeRequests - 1);
          await this.applyInactivityTimeout(container);
          await this.ctx.storage.setAlarm(Date.now() + this.getSleepAfterMs()).catch(() => undefined);
        });

        if (!isInstallPost) {
          return await trackedPromise;
        }

        this.ctx.waitUntil(
          trackedPromise
            .then(async (r) => {
              if (!returnedDirectly) {
                await r.body?.cancel().catch(() => undefined);
              }
            })
            .catch(() => undefined),
        );

        const raceOutcome = await Promise.race([
          trackedPromise.then((res) => ({ kind: 'response' as const, res })),
          new Promise<{ kind: 'pending' }>((resolve) =>
            setTimeout(() => resolve({ kind: 'pending' }), 75_000),
          ),
        ]);

        if (raceOutcome.kind === 'response') {
          returnedDirectly = true;
          return raceOutcome.res;
        }

        const progressHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Instalasi OJS 3.6 Sedang Berjalan · VZ Journal</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#0f172a;margin:0;padding:2rem 1rem;display:flex;justify-content:center;align-items:center;min-height:100vh}
    .card{max-width:560px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:2rem;box-shadow:0 4px 20px rgba(15,23,42,.06)}
    .badge{display:inline-block;font-family:monospace;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe}
    .badge.ok{background:#ecfdf5;color:#047857;border-color:#a7f3d0}
    h1{font-size:1.35rem;margin:.85rem 0 .5rem}
    p{font-size:.92rem;line-height:1.55;color:#475569}
    .status-box{margin:1.25rem 0;padding:1rem;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-family:monospace;font-size:.85rem}
    .actions{display:none;margin-top:1.25rem;padding-top:1rem;border-top:1px solid #e2e8f0}
    .btn{display:inline-block;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;font-size:.88rem;padding:.65rem 1rem;border-radius:10px}
  </style>
</head>
<body>
  <div class="card">
    <span id="badge" class="badge">Proses Instalasi Berjalan di Latar Belakang</span>
    <h1 id="title">Membuat Struktur Basis Data OJS 3.6...</h1>
    <p id="desc">Instalasi tetap dilanjutkan secara aman agar tidak terputus batas waktu browser. Halaman ini memantau progres secara otomatis setiap 3 detik — jangan menutup tab ini.</p>
    <div id="statusBox" class="status-box">Tabel OJS terbentuk: memeriksa...</div>
    <div id="actions" class="actions">
      <p><strong>Langkah terakhir:</strong> Ubah secret <code>OJS_INSTALLED</code> dari <code>Off</code> menjadi <code>On</code> di pengaturan layanan <code>vzjournal</code> Dashboard, lalu klik tombol di bawah untuk masuk:</p>
      <a href="/index.php/index/login" class="btn">Masuk ke Dashboard OJS →</a>
    </div>
  </div>
  <script>
    async function poll() {
      try {
        var res = await fetch('/__ojs_install_status', { cache: 'no-store' });
        if (!res.ok) return;
        var data = await res.json();
        var box = document.getElementById('statusBox');
        if (data.completed) {
          document.getElementById('badge').className = 'badge ok';
          document.getElementById('badge').textContent = 'Instalasi OJS Selesai';
          document.getElementById('title').textContent = 'Basis Data OJS 3.6 Berhasil Dipasang!';
          document.getElementById('desc').textContent = 'Seluruh tabel dan akun administrator OJS sudah aktif di MySQL Arenhost.';
          box.textContent = 'Selesai: ' + data.tableCount + ' tabel OJS aktif & akun admin siap.';
          document.getElementById('actions').style.display = 'block';
          return;
        }
        box.textContent = data.connected
          ? 'Tabel OJS terbentuk: ' + data.tableCount + ' tabel (sedang memproses migrasi...)'
          : 'Menunggu koneksi basis data...';
      } catch (e) {}
      setTimeout(poll, 3000);
    }
    setTimeout(poll, 1500);
  </script>
</body>
</html>`;

        return new Response(progressHtml, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      } catch (err) {
        this.ready = false;
        if (attempt === 0 && !bodySent && this.isTransientStopError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          continue;
        }
        const errorMsg = err instanceof Error ? err.message : String(err);
        console.error(
          JSON.stringify({
            message: 'ojs_container_fetch_error',
            host: originalHost,
            path: url.pathname,
            error: errorMsg,
          }),
        );
        return Response.json(
          {
            ok: false,
            service: 'ojs.journal.vz.gay',
            error: 'OJS editorial container is temporarily unavailable.',
            detail: errorMsg,
          },
          { status: 503 },
        );
      }
    }

    return new Response('Service Unavailable', { status: 503 });
  }
}
