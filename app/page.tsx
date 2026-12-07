import React from 'react';
import { PortalHomeView } from '@/components/PortalHomeView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { fetchLiveOjsJournals } from '@/lib/ojsHyperdriveRepo';
import {
  getPortalCallForPapers,
  getPortalFlagshipJournals,
  getSeedScholarlyPapers,
} from '@/lib/portalD1Repo';

export default async function HomePage() {
  const env = getCloudflareEnv();
  const [journals, cfpItems, liveOjs] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB),
    getPortalCallForPapers(env.JOURNAL_PORTAL_DB),
    fetchLiveOjsJournals(
      getHyperdriveBinding(env, 'HYPERDRIVE'),
      env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
    ),
  ]);

  return (
    <PortalHomeView
      journals={journals}
      cfpItems={cfpItems}
      featuredPapers={getSeedScholarlyPapers()}
      hyperdriveConnected={liveOjs.connected}
    />
  );
}
