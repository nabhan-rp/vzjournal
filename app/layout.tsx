import type { Metadata, Viewport } from 'next';
import { JournalProvider } from '@/components/JournalProvider';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { SEED_SCHOLARLY_PAPERS } from '@/lib/seedCatalog';
import { buildPageMetadata, detectRequestRoute } from '@/lib/seoMetadata';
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
  return buildPageMetadata({
    path: '/',
    title: 'VZ Journal — Portal Jurnal Ilmiah, Open DOI & AI Research Studio',
    description:
      'Portal utama jurnal ilmiah akses terbuka ekosistem vz.gay lengkap dengan penelusuran Open DOI (Crossref & OpenAlex), AI Literature Matrix, Peta Sitasi, Cek Naskah IMRaD, dan sistem editorial OJS 3.6.',
    keywords: [
      'VZ Journal',
      'Jurnal Ilmiah Open Access',
      'Open Journal Systems',
      'Open DOI Search',
      'Literature Matrix AI',
      'Crossref',
      'OpenAlex',
      'VZ Library',
      'VZ Science',
    ],
  });
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const route = await detectRequestRoute();
  const origin = `https://${route.portalHost}`;
  const aliasOrigin = `https://${route.jurnalAliasHost}`;
  const ojsOrigin = `https://${route.ojsHost}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${origin}/#organization`,
        name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
        url: VZ_ECOSYSTEM_LINKS.portal,
        sameAs: [origin, aliasOrigin, ojsOrigin, VZ_ECOSYSTEM_LINKS.library, VZ_ECOSYSTEM_LINKS.science],
      },
      {
        '@type': 'WebSite',
        '@id': `${origin}/#website`,
        url: origin,
        name: 'VZ Journal',
        alternateName: [route.portalHost, route.jurnalAliasHost, route.ojsHost],
        inLanguage: ['id-ID', 'en-US'],
        publisher: { '@id': `${origin}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${origin}/search?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${origin}/#webapp`,
        name: 'VZ Journal Discovery & Research Studio',
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'All',
        url: origin,
        publisher: { '@id': `${origin}/#organization` },
      },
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
        <link
          rel="alternate"
          type="text/plain"
          title="LLMs Manifest"
          href="/llms.txt"
        />
        <link
          rel="alternate"
          type="text/plain"
          title="LLMs Full Reference"
          href="/llms-full.txt"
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
          initialHost={route.normalizedHost}
          initialMatrixPapers={SEED_SCHOLARLY_PAPERS.slice(0, 2)}
        >
          {children}
        </JournalProvider>
      </body>
    </html>
  );
}
