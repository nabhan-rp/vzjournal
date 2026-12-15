'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Sparkles,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { useJournal } from './JournalProvider';

export function JournalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const {
    lang,
    setLang,
    theme,
    toggleTheme,
    savedPapers,
    matrixPapers,
    activeHost,
    authUser,
    scholarMatch,
    lookupOrcid,
  } = useJournal();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [orcidInput, setOrcidInput] = useState('');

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
              href={VZ_ECOSYSTEM_LINKS.myAccount}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap min-h-[36px]"
            >
              <span>Akun VZ</span>
            </a>

            {authUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-200 whitespace-nowrap min-h-[36px]"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span className="max-w-[110px] truncate">
                    {authUser.username ? `@${authUser.username}` : authUser.name}
                  </span>
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg dark:border-[#232732] dark:bg-[#13161C] z-50">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {authUser.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {authUser.email || authUser.vzMail}
                    </p>

                    {scholarMatch && (
                      <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] dark:border-[#232732] dark:bg-[#0B0D11]">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>
                            {scholarMatch.roles.length > 0
                              ? `${lang === 'id' ? 'Terhubung:' : 'Matched:'} ${scholarMatch.roles
                                  .map((r) => (r === 'author' ? (lang === 'id' ? 'Penulis' : 'Author') : 'Reviewer'))
                                  .join(' & ')}`
                              : lang === 'id'
                                ? 'Profil Akademik Siap'
                                : 'Scholarly Profile Ready'}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-500 dark:text-slate-400">
                          {scholarMatch.authoredSubmissionsCount} {lang === 'id' ? 'naskah' : 'submissions'} &middot;{' '}
                          {scholarMatch.activeReviewsCount} {lang === 'id' ? 'ulasan aktif' : 'active reviews'}
                        </p>
                        {scholarMatch.orcid && (
                          <p className="mt-0.5 font-mono text-[10px] text-blue-700 dark:text-blue-300">
                            ORCID: {scholarMatch.orcid}
                          </p>
                        )}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void lookupOrcid(orcidInput);
                      }}
                      className="mt-2.5 flex gap-1.5"
                    >
                      <input
                        type="text"
                        value={orcidInput}
                        onChange={(e) => setOrcidInput(e.target.value)}
                        placeholder="0000-0000-0000-0000"
                        aria-label="ORCID iD"
                        className="flex-1 rounded-lg border border-slate-300 bg-[#FAFAFA] px-2 py-1 font-mono text-[11px] text-slate-900 dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#2E3545] dark:text-slate-200"
                      >
                        {lang === 'id' ? 'Cek ORCID' : 'Match'}
                      </button>
                    </form>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-[#1E232E]">
                      <a
                        href={VZ_ECOSYSTEM_LINKS.myAccount}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                      >
                        Akun VZ &rarr;
                      </a>
                      <a
                        href="/auth/logout"
                        rel="nofollow"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>{lang === 'id' ? 'Keluar' : 'Sign Out'}</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <a
                href={`/auth/login?returnTo=${encodeURIComponent(pathname)}`}
                rel="nofollow"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200 dark:hover:bg-[#191E28] whitespace-nowrap min-h-[36px]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Masuk' : 'Sign In'}</span>
              </a>
            )}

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
              <a
                href={VZ_ECOSYSTEM_LINKS.myAccount}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-[#191E28]"
              >
                <span>Akun VZ</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
              {authUser ? (
                <a
                  href="/auth/logout"
                  rel="nofollow"
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-[#191E28]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{lang === 'id' ? 'Keluar Akun' : 'Sign Out'}</span>
                </a>
              ) : (
                <a
                  href={`/auth/login?returnTo=${encodeURIComponent(pathname)}`}
                  rel="nofollow"
                  className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#191E28]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{lang === 'id' ? 'Masuk dengan Akun VZ' : 'Sign In with Akun VZ'}</span>
                </a>
              )}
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
                  ? 'Portal jurnal ilmiah akses terbuka, penelusuran Open DOI, dan studio sintesis riset AI dalam ekosistem akademik vz.gay.'
                  : 'Open-access academic journal portal, Open DOI discovery, and AI research synthesis studio in the vz.gay academic ecosystem.'}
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
              <a href={VZ_ECOSYSTEM_LINKS.myAccount} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white">
                Akun VZ
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
