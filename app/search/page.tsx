import type { Metadata } from 'next';
import React from 'react';
import { OpenDoiExplorerView } from '@/components/OpenDoiExplorerView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { executeFederatedScholarlySearch } from '@/lib/openDoiSearch';
import { buildPageMetadata, detectRequestRoute } from '@/lib/seoMetadata';

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawQ = resolvedParams.q;
  const query = (Array.isArray(rawQ) ? (rawQ[0] ?? '') : (rawQ ?? '')).trim();

  return buildPageMetadata({
    path: '/search',
    title: query
      ? `Hasil Pencarian "${query}" — Open DOI Explorer · VZ Journal`
      : 'Penelusuran Open DOI, Crossref & OpenAlex — VZ Journal',
    description:
      'Cari artikel jurnal ilmiah, DOI permanen, abstrak, graf jaringan sitasi, dan ekspor sitasi APA/IEEE/MLA/Chicago/BibTeX/RIS dari Crossref, OpenAlex, dan OJS 3.6.',
    noIndex: Boolean(query),
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawQ = resolvedParams.q;
  const query = Array.isArray(rawQ) ? (rawQ[0] ?? '') : (rawQ ?? '');

  const env = getCloudflareEnv();
  const route = await detectRequestRoute();
  const initialData = await executeFederatedScholarlySearch({
    query,
    page: 1,
    hyperdrive: getHyperdriveBinding(env, 'HYPERDRIVE'),
    kv: env.JOURNAL_KV,
    ojsBaseUrl: env.APP_OJS_URL ?? `https://${route.ojsHost}`,
  });

  return (
    <OpenDoiExplorerView
      initialQuery={query}
      initialResults={initialData.results}
      initialProviders={initialData.providersUsed}
      initialDetectedDoi={initialData.detectedDoi}
    />
  );
}
