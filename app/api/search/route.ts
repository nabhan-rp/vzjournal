import { NextResponse } from 'next/server';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { executeFederatedScholarlySearch } from '@/lib/openDoiSearch';

export async function GET(request: Request) {
  const env = getCloudflareEnv();
  const url = new URL(request.url);
  const query = url.searchParams.get('q') ?? '';
  const page = Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1;
  const onlyOpenAccess = url.searchParams.get('oa') === '1';
  const yearFromRaw = Number.parseInt(url.searchParams.get('yearFrom') ?? '0', 10);
  const sourceParam = url.searchParams.get('source');
  const sourceFilter =
    sourceParam === 'vz-ojs' || sourceParam === 'global-doi' ? sourceParam : 'all';

  const result = await executeFederatedScholarlySearch({
    query,
    page,
    onlyOpenAccess,
    yearFrom: yearFromRaw > 1900 ? yearFromRaw : undefined,
    sourceFilter,
    hyperdrive: getHyperdriveBinding(env, 'HYPERDRIVE'),
    kv: env.JOURNAL_KV,
    ojsBaseUrl: env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
  });

  return NextResponse.json(
    {
      ok: true,
      ...result,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=120, s-maxage=600',
      },
    },
  );
}
