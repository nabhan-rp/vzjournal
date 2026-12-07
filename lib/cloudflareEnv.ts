import { env as cfWorkerEnv } from 'cloudflare:workers';

export function getCloudflareEnv(): Partial<Env> {
  try {
    return (cfWorkerEnv ?? {}) as Partial<Env>;
  } catch {
    return {};
  }
}

export function getHyperdriveBinding(
  sourceEnv: unknown,
  bindingName: 'HYPERDRIVE' | 'HYPERDRIVE_FRESH',
): Hyperdrive | undefined {
  if (!sourceEnv || typeof sourceEnv !== 'object') return undefined;
  const candidate = (sourceEnv as Record<string, unknown>)[bindingName];
  if (candidate && typeof candidate === 'object' && 'host' in candidate) {
    return candidate as Hyperdrive;
  }
  return undefined;
}
