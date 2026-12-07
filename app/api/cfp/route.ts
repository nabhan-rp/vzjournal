import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { getPortalCallForPapers } from '@/lib/portalD1Repo';

export async function GET() {
  const env = getCloudflareEnv();
  const items = await getPortalCallForPapers(env.JOURNAL_PORTAL_DB);

  return NextResponse.json({
    ok: true,
    count: items.length,
    items,
  });
}
