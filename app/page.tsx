import type { Metadata } from 'next';
import React from 'react';
import { PortalHomeView } from '@/components/PortalHomeView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { fetchLiveOjsJournals } from '@/lib/ojsHyperdriveRepo';
import {
  getPortalCallForPapers,
  getPortalFlagshipJournals,
  getSeedScholarlyPapers,
} from '@/lib/portalD1Repo';
import { buildPageMetadata, detectRequestRoute } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/',
    title: 'VZ Journal — Portal Jurnal Ilmiah, Open DOI & AI Research Studio',
    description:
      'Jelajahi jurnal ilmiah peer-reviewed akses terbuka, pencarian Open DOI (Crossref & OpenAlex), AI Literature Matrix, Peta Sitasi, dan pengiriman naskah melalui OJS 3.6.',
  });
}

export default async function HomePage() {
  const env = getCloudflareEnv();
  const route = await detectRequestRoute();
  const ojsUrl = env.APP_OJS_URL ?? `https://${route.ojsHost}`;
  const [journals, cfpItems, liveOjs] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB),
    getPortalCallForPapers(env.JOURNAL_PORTAL_DB),
    fetchLiveOjsJournals(getHyperdriveBinding(env, 'HYPERDRIVE'), ojsUrl),
  ]);
  const featuredPapers = getSeedScholarlyPapers();

  const homeItemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'VZ Journal Flagship Periodicals & Featured Scholarly Articles',
    itemListElement: [
      ...journals.map((j, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': 'Periodical',
          name: j.title.id,
          alternateName: j.acronym,
          issn: j.eIssn,
          url: j.ojsUrl,
          isAccessibleForFree: true,
        },
      })),
      ...featuredPapers.slice(0, 4).map((p, idx) => ({
        '@type': 'ListItem',
        position: journals.length + idx + 1,
        item: {
          '@type': 'ScholarlyArticle',
          headline: p.title,
          name: p.title,
          datePublished: p.publishedAt,
          sameAs: `https://doi.org/${p.doi}`,
          url: p.url,
          isAccessibleForFree: true,
        },
      })),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeItemListJsonLd) }}
      />
      <PortalHomeView
        journals={journals}
        cfpItems={cfpItems}
        featuredPapers={featuredPapers}
        hyperdriveConnected={liveOjs.connected}
      />
    </>
  );
}
