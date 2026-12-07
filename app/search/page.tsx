import React from 'react';
import { OpenDoiExplorerView } from '@/components/OpenDoiExplorerView';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { executeFederatedScholarlySearch } from '@/lib/openDoiSearch';

export default async function SearchPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const rawQ = resolvedParams.q;
  const query = Array.isArray(rawQ) ? (rawQ[0] ?? '') : (rawQ ?? '');

  const env = getCloudflareEnv();
  const initialData = await executeFederatedScholarlySearch({
    query,
    page: 1,
    hyperdrive: getHyperdriveBinding(env, 'HYPERDRIVE'),
    kv: env.JOURNAL_KV,
    ojsBaseUrl: env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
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
