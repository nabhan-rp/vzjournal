import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { JournalProvider } from '@/components/JournalProvider';
import { resolveJournalHost, VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { SEED_SCHOLARLY_PAPERS } from '@/lib/seedCatalog';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAFAFA' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0D11' },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL('https://journal.vz.gay'),
    title: 'VZ Journal — Portal Jurnal Ilmiah, Open DOI & AI Research Studio',
    description:
      'Portal utama jurnal ilmiah akses terbuka ekosistem vz.gay (journal.vz.gay & jurnal.vz.gay) lengkap dengan penelusuran Open DOI (Crossref & OpenAlex), AI Literature Matrix, Peta Sitasi, Cek Naskah IMRaD, dan mesin editorial OJS 3.6 (ojs.journal.vz.gay).',
    applicationName: 'VZ Journal',
    keywords: [
      'VZ Journal',
      'journal.vz.gay',
      'jurnal.vz.gay',
      'ojs.journal.vz.gay',
      'Open Journal Systems',
      'Open DOI Search',
      'Literature Matrix AI',
      'VZ Library',
      'VZ Science',
    ],
    authors: [
      {
        name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
        url: VZ_ECOSYSTEM_LINKS.portal,
      },
    ],
    alternates: {
      canonical: 'https://journal.vz.gay/',
      types: {
        'application/rss+xml': 'https://journal.vz.gay/feed.xml',
      },
    },
    openGraph: {
      title: 'VZ Journal — Open-Access Academic Publishing & AI Research Studio',
      description:
        'Katalog jurnal ilmiah peer-reviewed, penelusuran Open DOI global, matriks tinjauan pustaka AI, dataset terbuka, dan pembaca edisi 3D Flipbook.',
      siteName: 'VZ Journal · vz.gay',
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
      url: 'https://journal.vz.gay/',
    },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let detectedHost = 'journal.vz.gay';
  try {
    const hdrs = await headers();
    const rawHost =
      hdrs.get('x-vz-original-host') ||
      hdrs.get('x-forwarded-host') ||
      hdrs.get('host') ||
      'journal.vz.gay';
    detectedHost = resolveJournalHost(rawHost).normalizedHost;
  } catch {
    // Default during static prerender passes
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'VZ Journal',
    alternateName: ['VZ Journal Portal', 'jurnal.vz.gay', 'ojs.journal.vz.gay'],
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'All',
    url: 'https://journal.vz.gay/',
    publisher: {
      '@type': 'Organization',
      name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
      url: VZ_ECOSYSTEM_LINKS.portal,
    },
    sameAs: [
      'https://journal.vz.gay',
      'https://jurnal.vz.gay',
      'https://ojs.journal.vz.gay',
      'https://library.vz.gay',
      'https://science.vz.gay',
    ],
  };

  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..600&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
        />
        <link
          rel="search"
          type="application/opensearchdescription+xml"
          title="VZ Journal Open DOI Search"
          href="/opensearch.xml"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem('vz_journal_theme')||localStorage.getItem('vz_library_theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(s==='dark'||(!s&&d)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className="min-h-screen bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100 antialiased selection:bg-blue-700 selection:text-white"
        suppressHydrationWarning
      >
        <JournalProvider
          initialHost={detectedHost}
          initialMatrixPapers={SEED_SCHOLARLY_PAPERS.slice(0, 2)}
        >
          {children}
        </JournalProvider>
      </body>
    </html>
  );
}
