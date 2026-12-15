import type { Metadata } from 'next';
import React from 'react';
import { JournalsDirectoryView } from '@/components/JournalsDirectoryView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { fetchLiveOjsJournals } from '@/lib/ojsHyperdriveRepo';
import { getPortalFlagshipJournals } from '@/lib/portalD1Repo';
import { buildPageMetadata, detectRequestRoute } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/journals',
    title: 'Katalog Jurnal Resmi Akses Terbuka — VZ Journal',
    description:
      'Direktori jurnal ilmiah peer-reviewed bebas biaya publikasi (Diamond Open Access · Zero APC) beserta e-ISSN, frekuensi terbit, dan tautan pengiriman naskah OJS 3.6.',
    keywords: [
      'Katalog Jurnal VZ',
      'Diamond Open Access Indonesia',
      'Jurnal Tanpa APC',
      'OJS 3.6',
      'VZ Journal',
    ],
  });
}

export default async function JournalsPage() {
  const env = getCloudflareEnv();
  const route = await detectRequestRoute();
  const ojsUrl = env.APP_OJS_URL ?? `https://${route.ojsHost}`;
  const [journals, liveOjs] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB),
    fetchLiveOjsJournals(getHyperdriveBinding(env, 'HYPERDRIVE'), ojsUrl),
  ]);

  const journalsJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Katalog Jurnal Resmi VZ Journal',
    itemListElement: journals.map((j, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Periodical',
        name: j.title.id,
        alternateName: j.acronym,
        issn: j.eIssn,
        url: j.ojsUrl,
        description: j.scope.id,
        isAccessibleForFree: true,
        license: 'https://creativecommons.org/licenses/by/4.0/',
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(journalsJsonLd) }}
      />
      <JournalsDirectoryView
        journals={journals}
        hyperdriveConnected={liveOjs.connected}
      />
    </>
  );
}
