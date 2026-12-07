import React from 'react';
import { JournalsDirectoryView } from '@/components/JournalsDirectoryView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { fetchLiveOjsJournals } from '@/lib/ojsHyperdriveRepo';
import { getPortalFlagshipJournals } from '@/lib/portalD1Repo';

export default async function JournalsPage() {
  const env = getCloudflareEnv();
  const [journals, liveOjs] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB),
    fetchLiveOjsJournals(
      getHyperdriveBinding(env, 'HYPERDRIVE'),
      env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
    ),
  ]);

  return (
    <JournalsDirectoryView
      journals={journals}
      hyperdriveConnected={liveOjs.connected}
    />
  );
}
