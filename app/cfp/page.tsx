import type { Metadata } from 'next';
import React from 'react';
import { CfpBoardView } from '@/components/CfpBoardView';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { getPortalCallForPapers } from '@/lib/portalD1Repo';
import { buildPageMetadata } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/cfp',
    title: 'Call for Papers & Jadwal Edisi Khusus — VZ Journal',
    description:
      'Daftar Call for Papers terbuka di seluruh jurnal ekosistem VZ tanpa biaya publikasi (Zero APC), beserta batas waktu pengiriman dan topik riset unggulan.',
  });
}

export default async function CfpPage() {
  const env = getCloudflareEnv();
  const items = await getPortalCallForPapers(env.JOURNAL_PORTAL_DB);

  return <CfpBoardView items={items} />;
}
