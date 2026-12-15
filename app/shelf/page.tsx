import type { Metadata } from 'next';
import React from 'react';
import { ResearchShelfView } from '@/components/ResearchShelfView';
import { buildPageMetadata } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/shelf',
    title: 'Rak Riset & Sitasi Tersimpan — VZ Journal',
    description:
      'Kelola koleksi artikel ilmiah tersimpan, catatan baca pribadi, dan ekspor daftar pustaka riset Anda di VZ Journal.',
    noIndex: true,
  });
}

export default function ShelfPage() {
  return <ResearchShelfView />;
}
