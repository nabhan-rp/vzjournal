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

  private async applyInactivityTimeout(container: ContainerBridgeApi): Promise<void> {
    if (typeof container.setInactivityTimeout === 'function') {
      try {
        await container.setInactivityTimeout(this.getSleepAfterMs());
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
      AUTH0_BUTTON_LABEL: this.env.AUTH0_BUTTON_LABEL ?? 'Continue with VZ Account',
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
      'OJS_APP_KEY',
      'OJS_SALT',
      'OJS_API_KEY_SECRET',
      'AUTH0_CLIENT_SECRET',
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
        return await container.getTcpPort(8080).fetch(forwardReq);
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
