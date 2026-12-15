import type { Metadata } from 'next';
import React from 'react';
import { LiteratureMatrixView } from '@/components/LiteratureMatrixView';
import { buildPageMetadata } from '@/lib/seoMetadata';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    path: '/matrix',
    title: 'AI Literature Matrix Studio — Sintesis Pustaka · VZ Journal',
    description:
      'Bandingkan hingga 6 makalah ilmiah secara berdampingan untuk memetakan metodologi, temuan empiris, celah riset, dan ekspor tabel Markdown/CSV.',
  });
}

export default function MatrixPage() {
  return <LiteratureMatrixView />;
}
