import { env as cfWorkerEnv } from 'cloudflare:workers';

export function getCloudflareEnv(): Partial<Env> {
  try {
    return (cfWorkerEnv ?? {}) as Partial<Env>;
  } catch {
    return {};
  }
}
