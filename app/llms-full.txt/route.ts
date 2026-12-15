import { serveEdgeAiManifest } from '@/lib/aiCrawlerManifests';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { resolveJournalHost } from '@/lib/hostRouter';

export async function GET(request: Request) {
  const env = getCloudflareEnv();
  const url = new URL(request.url);
  const route = resolveJournalHost(request.headers.get('host') ?? url.hostname, url.pathname, url.search);
  return serveEdgeAiManifest(request, env, route, {
    isFull: true,
    canonicalFilename: 'llms-full.txt',
  });
}
