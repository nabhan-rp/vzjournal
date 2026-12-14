'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Database,
  FileCheck2,
  FileSpreadsheet,
  GitBranch,
  Layers,
  Search,
  Sparkles,
} from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import type {
  CallForPapersItem,
  FlagshipJournal,
  ScholarlyPaper,
} from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';
import { PaperReaderModal } from './PaperReaderModal';

export function PortalHomeView({
  journals,
  cfpItems,
  featuredPapers,
  hyperdriveConnected,
}: {
  journals: FlagshipJournal[];
  cfpItems: CallForPapersItem[];
  featuredPapers: ScholarlyPaper[];
  hyperdriveConnected: boolean;
}) {
  const router = useRouter();
  const { lang, isPaperSaved, toggleSavePaper, isInMatrix, toggleMatrixPaper } = useJournal();
  const [heroQuery, setHeroQuery] = useState('');
  const [activePaper, setActivePaper] = useState<ScholarlyPaper | null>(null);
  const [readerTab, setReaderTab] = useState<'focus' | 'flipbook' | 'graph' | 'cite-data'>('focus');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = heroQuery.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const studioFeatures = [
    {
      href: '/matrix',
      icon: Sparkles,
      badge: 'AI Studio',
      title: lang === 'id' ? 'AI Literature Matrix Studio' : 'AI Literature Matrix Studio',
      desc:
        lang === 'id'
          ? 'Pilih 2–6 jurnal untuk menyusun tabel perbandingan Metodologi, Temuan, & Research Gap otomatis siap ekspor ke CSV/Bab 2.'
          : 'Select 2–6 papers to auto-synthesize Methodology, Key Findings, and Research Gap matrices ready for CSV/Markdown export.',
    },
    {
      href: '/precheck',
      icon: FileCheck2,
      badge: 'Author Copilot',
      title: lang === 'id' ? 'Cek Kesiapan Naskah IMRaD' : 'IMRaD Manuscript Pre-Checker',
      desc:
        lang === 'id'
          ? 'Uji kualitas abstrak, struktur IMRaD, dan kelengkapan DOI daftar pustaka sebelum mengirim naskah ke OJS.'
          : 'Audit abstract structure, IMRaD completeness, and reference DOI hygiene before submitting to OJS peer review.',
    },
    {
      href: '/cfp',
      icon: CalendarClock,
      badge: 'IDR 0 · Diamond OA',
      title: lang === 'id' ? 'Papan Call for Papers & Edisi Khusus' : 'Call for Papers & Special Issues',
      desc:
        lang === 'id'
          ? 'Pantau tenggat penerimaan naskah, waktu review rata-rata 18–24 hari, dan mulai menulis langsung dengan template VZ Desk.'
          : 'Track open submission deadlines, fast 18–24 day first decisions, and start writing directly in VZ Desk.',
    },
    {
      href: '/shelf',
      icon: Layers,
      badge: 'BibTeX · RIS · APA',
      title: lang === 'id' ? 'Rak Riset & Ekspor Daftar Pustaka Massal' : 'Research Shelf & Batch BibTeX/RIS',
      desc:
        lang === 'id'
          ? 'Simpan makalah lintas jurnal ke rak pribadi tersinkronisasi, tulis catatan kutipan, dan unduh 1 file .bib/.ris untuk Zotero & Mendeley.'
          : 'Save papers across venues to your synced research shelf, attach notes, and batch-export .bib/.ris bibliographies.',
    },
  ];

  return (
    <JournalShell>
      <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 sm:pt-12">
        {/* SECTION 1: HERO DISCOVERY & DIRECT DOI RESOLVER */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs dark:border-[#232732] dark:bg-[#13161C]">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Diamond Open Access &middot; Zero APC</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-600 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-300">
              <Database className="h-3.5 w-3.5" />
              <span>
                {hyperdriveConnected
                  ? 'Katalog OJS 3.6: Tersinkronisasi'
                  : 'Katalog Ilmiah & Open DOI: Aktif'}
              </span>
            </span>
          </div>

          <h1 className="mt-4 max-w-3xl font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl text-balance">
            {lang === 'id'
              ? 'Portal Jurnal Ilmiah, Penelusuran Open DOI & Studio Sintesis Riset.'
              : 'Open-Access Academic Journals, Open DOI Discovery & AI Research Studio.'}
          </h1>
          <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Gerbang terpadu publikasi ilmiah ekosistem vz.gay — menghubungkan katalog jurnal peer-reviewed OJS 3.6 (ojs.journal.vz.gay) dengan jutaan artikel Open DOI global, matriks tinjauan pustaka AI, graf jaringan sitasi, dataset CSV terbuka, dan pembaca edisi 3D Flipbook.'
              : 'Unified scholarly gateway for the vz.gay ecosystem — uniting peer-reviewed OJS 3.6 journals (ojs.journal.vz.gay) with global Open DOI indexing, AI literature matrices, citation lineage graphs, inspectable CSV datasets, and 3D issue flipbooks.'}
          </p>

          <form onSubmit={handleHeroSearch} className="mt-6 max-w-3xl">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder={
                    lang === 'id'
                      ? 'Cari topik riset, penulis, kata kunci, atau tempel DOI langsung (mis. 10.62951/vzjcs...)'
                      : 'Search research topics, authors, keywords, or paste a DOI directly (e.g. 10.1108/...)'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-[#FAFAFA] py-3.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white dark:focus:border-blue-400"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 shrink-0"
              >
                <span>{lang === 'id' ? 'Telusuri Jurnal & DOI' : 'Search Journals & DOI'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-[11px]">{lang === 'id' ? 'Coba cepat:' : 'Try:'}</span>
              {[
                'Arsitektur Web Terdistribusi',
                'Open Journal Systems Indonesia',
                '10.62951/vzjcs.2026.3.4.101',
                'Machine Learning Healthcare',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => router.push(`/search?q=${encodeURIComponent(sample)}`)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:border-blue-500 hover:text-blue-700 dark:border-[#232732] dark:bg-[#191E28] dark:text-slate-300"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>
        </section>

        {/* SECTION 2: 4 INTERACTIVE RESEARCH STUDIO PILLARS (BEYOND GOOGLE SCHOLAR) */}
        <section className="mt-12" aria-labelledby="studio-pillars-heading">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Academic Research Studio
              </p>
              <h2
                id="studio-pillars-heading"
                className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {lang === 'id'
                  ? 'Lebih dari Sekadar Mesin Pencari Jurnal'
                  : 'Far Beyond a Basic Scholarly Search Box'}
              </h2>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {studioFeatures.map((feat) => {
              const Icon = feat.icon;
              return (
                <Link
                  key={feat.href}
                  href={feat.href}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-600/60 hover:shadow-md dark:border-[#232732] dark:bg-[#13161C] dark:hover:border-blue-500/60"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="rounded-full border border-slate-200 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-500 dark:border-[#2A303D] dark:text-slate-400">
                        {feat.badge}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-300">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {feat.desc}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
                    <span>{lang === 'id' ? 'Buka Studio' : 'Launch Tool'}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: VZ FLAGSHIP JOURNALS SHOWCASE */}
        <section className="mt-14" aria-labelledby="flagship-journals-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                ojs.journal.vz.gay &middot; Peer-Reviewed Periodicals
              </p>
              <h2
                id="flagship-journals-heading"
                className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {lang === 'id'
                  ? 'Katalog Jurnal Resmi Ekosistem VZ'
                  : 'VZ Ecosystem Flagship Peer-Reviewed Journals'}
              </h2>
            </div>
            <Link
              href="/journals"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>{lang === 'id' ? 'Lihat Semua Profil Jurnal & Dewan Editor' : 'View All Journals & Editorial Boards'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            {journals.map((j) => (
              <article
                key={j.slug}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="rounded-md px-2.5 py-1 font-mono text-xs font-bold text-white"
                      style={{ backgroundColor: j.accentHex }}
                    >
                      {j.acronym}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      e-ISSN {j.eIssn} &middot; {j.currentIssueLabel}
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
                    {j.title[lang]}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {j.tagline[lang]}
                  </p>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {j.scope[lang]}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {j.indexedIn.map((idxBadge) => (
                      <span
                        key={idxBadge}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-300"
                      >
                        {idxBadge}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-[#1E232E]">
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    <span>~{j.avgFirstDecisionDays}d First Decision</span> &middot;{' '}
                    <span>{j.publishedCount} Articles</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={j.ojsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      <span>{lang === 'id' ? 'Masuk Jurnal (OJS)' : 'Enter Journal (OJS)'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 4: FEATURED ARTICLES, 3D FLIPBOOK & REPRODUCIBLE DATASETS */}
        <section className="mt-14" aria-labelledby="featured-papers-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Open-Access Publications &middot; Reproducible Datasets
              </p>
              <h2
                id="featured-papers-heading"
                className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                {lang === 'id'
                  ? 'Artikel Pilihan, 3D Flipbook & Lampiran Dataset Terbuka'
                  : 'Featured Research Articles, 3D Flipbooks & Open Datasets'}
              </h2>
            </div>
            <Link
              href="/search"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>{lang === 'id' ? 'Jelajahi Jutaan Artikel Open DOI' : 'Explore Millions of Open DOI Works'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {featuredPapers.map((paper) => {
              const saved = isPaperSaved(paper.id);
              const inMatrix = isInMatrix(paper.id);
              return (
                <article
                  key={paper.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232732] dark:bg-[#13161C]"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        {paper.licenseLabel}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {paper.doi}
                      </span>
                      {paper.dataset && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2 py-0.5 text-blue-700 dark:text-blue-300">
                          <FileSpreadsheet className="h-3 w-3" />
                          <span>CSV Dataset</span>
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2.5 font-display text-lg font-bold leading-snug text-slate-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => {
                          setReaderTab('focus');
                          setActivePaper(paper);
                        }}
                        className="text-left hover:text-blue-700 dark:hover:text-blue-300"
                      >
                        {paper.title}
                      </button>
                    </h3>

                    <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {paper.authors.join(', ')} &middot; <span className="text-slate-500">{paper.journalTitle} ({paper.volumeIssue})</span>
                    </p>

                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                      {paper.abstract[lang]}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-[#1E232E]">
                    <button
                      type="button"
                      onClick={() => {
                        setReaderTab('focus');
                        setActivePaper(paper);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? 'Baca & Audio' : 'Read & Audio'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReaderTab('flipbook');
                        setActivePaper(paper);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200"
                    >
                      <span>3D Flipbook</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReaderTab('graph');
                        setActivePaper(paper);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>{paper.citedByCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleMatrixPaper(paper)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        inMatrix
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{inMatrix ? 'Matrix ✓' : '+ Matrix'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSavePaper(paper)}
                      aria-label="Bookmark paper"
                      className={`ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                        saved
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#2A303D] dark:text-slate-300'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* SECTION 5: ACTIVE CALL FOR PAPERS & VZ DESK / VZ FORUM BRIDGE */}
        <section className="mt-14 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-[#232732] dark:bg-[#13161C]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Open Call for Papers &middot; Diamond Open Access
              </p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Undangan Pengiriman Naskah & Edisi Khusus'
                  : 'Open Call for Papers & Special Issues'}
              </h2>
            </div>
            <Link
              href="/cfp"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
            >
              <span>{lang === 'id' ? 'Lihat Semua Jadwal & Panduan Penulis' : 'All Deadlines & Author Guidelines'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            {cfpItems.map((cfp) => (
              <div
                key={cfp.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-[#232732] dark:bg-[#0E1117]"
              >
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-blue-700 dark:text-blue-300">
                      Deadline: {cfp.submissionDeadline}
                    </span>
                    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      0 APC
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                    {cfp.issueTheme[lang]}
                  </h3>
                  <p className="mt-1 text-[11px] font-medium text-slate-500">
                    {cfp.journalTitle}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                    {cfp.summary[lang]}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-slate-200/70 dark:border-[#1E232E]">
                  <a
                    href={`${VZ_ECOSYSTEM_LINKS.desk}?template=${encodeURIComponent(cfp.vzDeskTemplate)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    <span>{lang === 'id' ? 'Tulis di VZ Desk' : 'Draft in VZ Desk'}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                  <Link
                    href="/precheck"
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <span>IMRaD Check</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <PaperReaderModal
        paper={activePaper}
        initialTab={readerTab}
        onClose={() => setActivePaper(null)}
        onSelectRelatedDoi={(doi) => {
          setActivePaper(null);
          router.push(`/search?q=${encodeURIComponent(doi)}`);
        }}
      />
    </JournalShell>
  );
}
