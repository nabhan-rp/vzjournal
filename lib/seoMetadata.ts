import type { Metadata } from 'next';
import { headers } from 'next/headers';
import {
  resolveJournalHost,
  VZ_ECOSYSTEM_LINKS,
  type HostRouteResolution,
} from './hostRouter';

export async function detectRequestRoute(): Promise<HostRouteResolution> {
  try {
    const hdrs = await headers();
    const rawHost =
      hdrs.get('x-vz-portal-host') ||
      hdrs.get('x-vz-original-host') ||
      hdrs.get('x-forwarded-host') ||
      hdrs.get('host') ||
      'journal.vz.gay';
    return resolveJournalHost(rawHost);
  } catch {
    return resolveJournalHost('journal.vz.gay');
  }
}

export async function buildPageMetadata(options: {
  path: string;
  title: string;
  description: string;
  keywords?: string[];
  noIndex?: boolean;
}): Promise<Metadata> {
  const route = await detectRequestRoute();
  const origin = `https://${route.portalHost}`;
  const aliasOrigin = `https://${route.jurnalAliasHost}`;
  const normalizedPath = options.path.startsWith('/') ? options.path : `/${options.path}`;
  const canonicalUrl = `${origin}${normalizedPath}`;
  const shouldIndex = !options.noIndex;

  return {
    metadataBase: new URL(origin),
    title: options.title,
    description: options.description,
    applicationName: 'VZ Journal',
    keywords: options.keywords ?? [
      'VZ Journal',
      route.portalHost,
      route.jurnalAliasHost,
      route.ojsHost,
      'Jurnal Ilmiah Open Access',
      'Open Journal Systems',
      'Open DOI Search',
      'Literature Matrix AI',
    ],
    authors: [
      {
        name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
        url: VZ_ECOSYSTEM_LINKS.portal,
      },
    ],
    alternates: {
      canonical: canonicalUrl,
      languages: {
        'id-ID': canonicalUrl,
        'en-US': canonicalUrl,
        'x-default': canonicalUrl,
      },
      types: {
        'application/rss+xml': `${origin}/feed.xml`,
      },
    },
    robots: {
      index: shouldIndex,
      follow: true,
      googleBot: {
        index: shouldIndex,
        follow: true,
        'max-snippet': -1,
        'max-image-preview': 'large',
        'max-video-preview': -1,
      },
    },
    openGraph: {
      title: options.title,
      description: options.description,
      siteName: 'VZ Journal · vz.gay',
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
      url: canonicalUrl,
    },
    twitter: {
      card: 'summary_large_image',
      title: options.title,
      description: options.description,
    },
    other: {
      'vz:portal-alias': aliasOrigin,
      'vz:editorial-engine': `https://${route.ojsHost}`,
    },
  };
}
