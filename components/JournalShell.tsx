'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Bookmark, Globe, Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { useJournal } from './JournalProvider';

export function JournalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { lang, setLang, theme, toggleTheme, savedPapers, matrixPapers, activeHost } = useJournal();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    {
      href: '/journals',
      label: lang === 'id' ? 'Jurnal VZ' : 'Journals',
      active: pathname.startsWith('/journals'),
    },
    {
      href: '/search',
      label: 'Open DOI',
      active: pathname.startsWith('/search'),
    },
    {
      href: '/matrix',
      label: 'AI Matrix',
      badge: matrixPapers.length > 0 ? matrixPapers.length : undefined,
      active: pathname.startsWith('/matrix'),
    },
    {
      href: '/precheck',
      label: lang === 'id' ? 'Cek Naskah' : 'Pre-Check',
      active: pathname.startsWith('/precheck'),
    },
    {
      href: '/cfp',
      label: 'Call for Papers',
      active: pathname.startsWith('/cfp'),
    },
    {
      href: '/shelf',
      label: lang === 'id' ? 'Rak Riset' : 'Shelf',
      badge: savedPapers.length > 0 ? savedPapers.length : undefined,
      active: pathname.startsWith('/shelf'),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar matching VZ Library */}
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-[#FAFAFA]/95 backdrop-blur-sm dark:border-[#232732] dark:bg-[#0B0D11]/95">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              VZ Journal
            </Link>
            <span className="hidden sm:inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-300">
              {activeHost === 'jurnal.vz.gay' ? 'jurnal.vz.gay' : 'Academic Hub'}
            </span>
          </div>

          {/* Zone 2: Concise Single-Line Navigation */}
          <nav
            aria-label={lang === 'id' ? 'Navigasi Utama VZ Journal' : 'Primary VZ Journal Navigation'}
            className="hidden lg:flex items-center gap-5 text-sm font-medium"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  item.active
                    ? 'border-slate-900 text-slate-900 dark:border-white dark:text-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          {/* Zone 3: Theme, Language & Primary Editorial OJS CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={lang === 'id' ? 'Ganti tema warna' : 'Toggle color theme'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setLang(lang === 'id' ? 'en' : 'id')}
              aria-label="Switch Language"
              className="hidden sm:inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <a
              href={VZ_ECOSYSTEM_LINKS.ojsEngine}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap min-h-[36px]"
            >
              <span>{lang === 'id' ? 'Kirim Naskah (OJS)' : 'Submit (OJS)'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={lang === 'id' ? 'Menu navigasi' : 'Navigation menu'}
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 dark:border-[#232732] dark:bg-[#13161C]"
          >
            <div className="flex flex-col gap-1">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
              >
                {lang === 'id' ? 'Beranda Portal VZ Journal' : 'VZ Journal Portal Home'}
              </Link>
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
                >
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && (
                    <span className="rounded-full bg-blue-600 px-2 py-0.5 font-mono text-xs text-white">
                      {item.badge}
                    </span>
                  )}
                </Link>
              ))}
              <button
                type="button"
                onClick={() => {
                  setLang(lang === 'id' ? 'en' : 'id');
                  setMobileMenuOpen(false);
                }}
                className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 dark:border-[#232732] dark:text-slate-300"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Switch to English (EN)' : 'Ganti ke Bahasa Indonesia (ID)'}</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Floating Quick Matrix Bar when researcher selects 2+ papers */}
      {matrixPapers.length >= 2 && !pathname.startsWith('/matrix') && (
        <div className="fixed bottom-5 right-5 z-30">
          <Link
            href="/matrix"
            className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {lang === 'id'
                ? `Bandingkan ${matrixPapers.length} Jurnal di AI Matrix →`
                : `Synthesize ${matrixPapers.length} Papers in AI Matrix →`}
            </span>
          </Link>
        </div>
      )}

      {/* Institutional Ecosystem Footer matching VZ Library */}
      <footer className="mt-16 border-t border-slate-200 bg-white dark:border-[#232732] dark:bg-[#0E1117]">
        <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
            <div>
              <p className="font-display text-base font-bold text-slate-900 dark:text-white">
                VZ Journal
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {lang === 'id'
                  ? 'Portal jurnal ilmiah akses terbuka, penelusuran Open DOI, dan studio sintesis riset AI pada infrastruktur Hybrid Serverless Cloudflare ekosistem vz.gay.'
                  : 'Open-access academic journal portal, Open DOI discovery, and AI research synthesis studio running on Cloudflare Hybrid Serverless infrastructure.'}
              </p>
              <p className="mt-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                PT Galeri Langkah Bahagia Yuwana (galbay)
              </p>
            </div>

            <div>
              <p className="font-display text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {lang === 'id' ? 'Studio Riset & Portal' : 'Research Studio'}
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li><Link href="/journals" className="hover:text-slate-900 dark:hover:text-white">{lang === 'id' ? 'Katalog Jurnal Resmi VZ' : 'Flagship VZ Journals'}</Link></li>
                <li><Link href="/search" className="hover:text-slate-900 dark:hover:text-white">{lang === 'id' ? 'Penelusuran Open DOI & Crossref' : 'Open DOI & Crossref Explorer'}</Link></li>
                <li><Link href="/matrix" className="hover:text-slate-900 dark:hover:text-white">{lang === 'id' ? 'AI Literature Matrix Studio' : 'AI Literature Matrix Studio'}</Link></li>
                <li><Link href="/precheck" className="hover:text-slate-900 dark:hover:text-white">{lang === 'id' ? 'Cek Kesiapan Naskah IMRaD' : 'IMRaD Manuscript Pre-Check'}</Link></li>
                <li><Link href="/cfp" className="hover:text-slate-900 dark:hover:text-white">Call for Papers &amp; Special Issues</Link></li>
              </ul>
            </div>

            <div>
              <p className="font-display text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {lang === 'id' ? 'Mesin OJS & Indeksasi' : 'OJS Engine & Feeds'}
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li><a href={VZ_ECOSYSTEM_LINKS.ojsEngine} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">OJS 3.6 Editorial (ojs.journal.vz.gay) ↗</a></li>
                <li><a href={`${VZ_ECOSYSTEM_LINKS.ojsEngine}/index/oai`} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">OAI-PMH 2.0 Repository ↗</a></li>
                <li><a href="/feed.xml" className="hover:text-slate-900 dark:hover:text-white">RSS 2.0 Scholarly Feed</a></li>
                <li><a href="/opensearch.xml" className="hover:text-slate-900 dark:hover:text-white">OpenSearch Discovery</a></li>
                <li><a href="/llms.txt" className="hover:text-slate-900 dark:hover:text-white">AI Manifest (/llms.txt)</a></li>
              </ul>
            </div>

            <div>
              <p className="font-display text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                {lang === 'id' ? 'Ekosistem vz.gay' : 'vz.gay Ecosystem'}
              </p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li><a href={VZ_ECOSYSTEM_LINKS.library} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">VZ Library (library.vz.gay) ↗</a></li>
                <li><a href={VZ_ECOSYSTEM_LINKS.science} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">VZ Science &amp; Knowledge ↗</a></li>
                <li><a href={VZ_ECOSYSTEM_LINKS.desk} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">VZ Desk Manuscript Editor ↗</a></li>
                <li><a href={VZ_ECOSYSTEM_LINKS.forum} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">VZ Academic Forum (forum.vz.gay) ↗</a></li>
                <li><a href={VZ_ECOSYSTEM_LINKS.search} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">VZ Search (search.vz.gay) ↗</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center dark:border-[#1E232E] dark:text-slate-400">
            <p>
              &copy; {new Date().getFullYear()} <strong>VZ Journal</strong> (journal.vz.gay &middot; jurnal.vz.gay &middot; ojs.journal.vz.gay)
            </p>
            <div className="flex items-center gap-4">
              <Link href="/shelf" className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white">
                <Bookmark className="h-3.5 w-3.5" />
                <span>{savedPapers.length} {lang === 'id' ? 'Tersimpan' : 'Saved'}</span>
              </Link>
              <a href={VZ_ECOSYSTEM_LINKS.accounts} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                VZ Account SSO
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
