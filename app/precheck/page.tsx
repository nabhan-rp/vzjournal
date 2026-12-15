import type { Metadata } from 'next';
import React from 'react';
import { PrecheckStudioView } from '@/components/PrecheckStudioView';
import { buildPageMetadata } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/precheck',
    title: 'Pemeriksa Kesiapan Naskah Pra-Submit IMRaD — VZ Journal',
    description:
      'Audit kelengkapan struktur IMRaD abstrak, jumlah kata ideal, dan kebersihan tautan DOI Crossref daftar pustaka sebelum mengirim naskah ke OJS 3.6.',
  });
}

export default function PrecheckPage() {
  return <PrecheckStudioView />;
}
