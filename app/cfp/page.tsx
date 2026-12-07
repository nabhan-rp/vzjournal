import React from 'react';
import { CfpBoardView } from '@/components/CfpBoardView';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { getPortalCallForPapers } from '@/lib/portalD1Repo';

export default async function CfpPage() {
  const env = getCloudflareEnv();
  const items = await getPortalCallForPapers(env.JOURNAL_PORTAL_DB);

  return <CfpBoardView items={items} />;
}
