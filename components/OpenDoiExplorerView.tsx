'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  ExternalLink,
  Search,
  Sparkles,
} from 'lucide-react';
import type { ScholarlyPaper } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';
import { PaperReaderModal } from './PaperReaderModal';

export function OpenDoiExplorerView({
  initialQuery,
  initialResults,
  initialProviders,
  initialDetectedDoi,
}: {
  initialQuery: string;
  initialResults: ScholarlyPaper[];
  initialProviders: string[];
  initialDetectedDoi: string | null;
}) {
  const { lang, isPaperSaved, toggleSavePaper, isInMatrix, toggleMatrixPaper, matrixPapers } =
    useJournal();

  const [query, setQuery] = useState(initialQuery);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'vz-ojs' | 'global-doi'>('all');
  const [onlyOpenAccess, setOnlyOpenAccess] = useState(false);
  const [yearFrom, setYearFrom] = useState<string>('');
  const [results, setResults] = useState<ScholarlyPaper[]>(initialResults);
  const [providers, setProviders] = useState<string[]>(initialProviders);
  const [detectedDoi, setDetectedDoi] = useState<string | null>(initialDetectedDoi);
  const [loading, setLoading] = useState(false);
  const [aiOverview, setAiOverview] = useState<string>('');
  const [aiLoading, setAiLoading] = useState(false);
  const [activePaper, setActivePaper] = useState<ScholarlyPaper | null>(null);

  const runSearch = useCallback(
    async (
      targetQuery: string,
      opts?: {
        source?: 'all' | 'vz-ojs' | 'global-doi';
        oa?: boolean;
        yr?: string;
      },
    ) => {
      const activeSource = opts?.source ?? sourceFilter;
      const activeOa = opts?.oa ?? onlyOpenAccess;
      const activeYr = opts?.yr ?? yearFrom;

      setLoading(true);
      setAiOverview('');
      try {
        const params = new URLSearchParams();
        if (targetQuery.trim()) params.set('q', targetQuery.trim());
        params.set('source', activeSource);
        if (activeOa) params.set('oa', '1');
        if (activeYr) params.set('yearFrom', activeYr);

        const res = await fetch(`/api/search?${params.toString()}`);
        const data = (await res.json()) as {
          results?: ScholarlyPaper[];
          providersUsed?: string[];
          detectedDoi?: string | null;
        };
        const fetched = Array.isArray(data.results) ? data.results : [];
        setResults(fetched);
        setProviders(Array.isArray(data.providersUsed) ? data.providersUsed : []);
        setDetectedDoi(data.detectedDoi ?? null);

        // Trigger AI Research Overview on top 4 results when query is non-empty
        if (targetQuery.trim().length > 2 && fetched.length > 0) {
          setAiLoading(true);
          const digest = fetched
            .slice(0, 4)
            .map(
              (p, i) =>
                `[${i + 1}] ${p.title} (${p.year}, ${p.journalTitle}): ${p.abstract[lang].slice(0, 260)}`,
            )
            .join('\n');
          void fetch('/api/ai-studio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'qa',
              lang,
              question:
                lang === 'id'
                  ? `Rangkum temuan ilmiah utama mengenai "${targetQuery}" dalam 3 kalimat padat beserta sitasi [1], [2].`
                  : `Summarize the primary scholarly findings on "${targetQuery}" in 3 concise sentences with [1], [2] citations.`,
              context: digest,
            }),
          })
            .then((r) => r.json() as Promise<{ answer?: string }>)
            .then((d) => {
              if (d.answer) setAiOverview(d.answer);
            })
            .catch(() => undefined)
            .finally(() => setAiLoading(false));
        }
      } finally {
        setLoading(false);
      }
    },
    [sourceFilter, onlyOpenAccess, yearFrom, lang],
  );

  useEffect(() => {
    setQuery(initialQuery);
    setResults(initialResults);
    setProviders(initialProviders);
    setDetectedDoi(initialDetectedDoi);
  }, [initialQuery, initialResults, initialProviders, initialDetectedDoi]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  return (
    <JournalShell>
      <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#232732] dark:bg-[#13161C]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
                Federated Academic Discovery &middot; VZ OJS + Crossref Polite Pool + OpenAlex
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Penelusuran Jurnal & Open DOI Resolver'
                  : 'Federated Journals & Open DOI Resolver'}
              </h1>
            </div>
            {matrixPapers.length > 0 && (
              <Link
                href="/matrix"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {lang === 'id'
                    ? `Buka AI Matrix (${matrixPapers.length})`
                    : `Open AI Matrix (${matrixPapers.length})`}
                </span>
              </Link>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    lang === 'id'
                      ? 'Ketik topik ilmiah, judul paper, atau DOI (mis. 10.62951/vzjcs.2026.3.4.101)...'
                      : 'Enter scholarly topic, paper title, or direct DOI (e.g. 10.1108/...)...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-[#FAFAFA] py-3 pl-10 pr-4 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                {loading ? (lang === 'id' ? 'Memuat...' : 'Searching...') : lang === 'id' ? 'Cari' : 'Search'}
              </button>
            </div>

            {/* Filters Bar */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {(
                [
                  { id: 'all', label: lang === 'id' ? 'Semua Sumber' : 'All Sources' },
                  { id: 'vz-ojs', label: lang === 'id' ? 'Jurnal Internal VZ (OJS)' : 'VZ Journals (OJS)' },
                  { id: 'global-doi', label: 'Global Open DOI (Crossref + OpenAlex)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSourceFilter(tab.id);
                    void runSearch(query, { source: tab.id });
                  }}
                  className={`rounded-full px-3 py-1 font-semibold ${
                    sourceFilter === tab.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <label className="ml-1 inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={onlyOpenAccess}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setOnlyOpenAccess(next);
                    void runSearch(query, { oa: next });
                  }}
                  className="rounded border-slate-300"
                />
                <span>{lang === 'id' ? 'Hanya Open Access' : 'Open Access Only'}</span>
              </label>

              <select
                aria-label="Filter start year"
                value={yearFrom}
                onChange={(e) => {
                  const yr = e.target.value;
                  setYearFrom(yr);
                  void runSearch(query, { yr });
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-700 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200"
              >
                <option value="">{lang === 'id' ? 'Semua Tahun' : 'Any Year'}</option>
                <option value="2026">&ge; 2026</option>
                <option value="2024">&ge; 2024</option>
                <option value="2020">&ge; 2020</option>
              </select>
            </div>
          </form>
        </div>

        {/* Direct DOI Resolution Notice */}
        {detectedDoi && (
          <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 font-mono text-xs text-emerald-800 dark:text-emerald-200">
            Direct DOI Resolved: <strong>https://doi.org/{detectedDoi}</strong>
          </div>
        )}

        {/* Workers AI Research Overview Card */}
        {(aiLoading || aiOverview) && (
          <section className="mt-5 rounded-xl border border-purple-500/30 bg-purple-500/5 p-5 dark:bg-purple-950/20">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-purple-700 dark:text-purple-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{lang === 'id' ? 'Ringkasan Riset AI' : 'AI Research Overview'}</span>
              </span>
              <Link
                href="/matrix"
                className="text-xs font-semibold text-purple-700 hover:underline dark:text-purple-300"
              >
                {lang === 'id' ? 'Lanjut ke Matriks Tinjauan Pustaka →' : 'Continue in Literature Matrix →'}
              </Link>
            </div>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              {aiLoading
                ? lang === 'id'
                  ? 'Merangkum temuan ilmiah utama dari hasil halaman pertama...'
                  : 'Synthesizing key scholarly findings from top results...'
                : aiOverview}
            </p>
          </section>
        )}

        {/* Status Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-slate-500">
          <span>
            {results.length} {lang === 'id' ? 'publikasi ditemukan' : 'publications returned'}
          </span>
          {providers.length > 0 && <span>Sources: {providers.join(' + ')}</span>}
        </div>

        {/* Results List */}
        <div className="mt-4 space-y-4">
          {results.map((paper, idx) => {
            const saved = isPaperSaved(paper.id);
            const inMatrix = isInMatrix(paper.id);
            return (
              <article
                key={paper.id}
                className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 dark:border-[#232732] dark:bg-[#13161C]"
              >
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-700 dark:bg-[#191E28] dark:text-slate-300">
                    [{idx + 1}]
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-semibold ${
                      paper.source === 'vz-ojs'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-[#191E28] dark:text-slate-300'
                    }`}
                  >
                    {paper.sectionLabel}
                  </span>
                  {paper.isOpenAccess && (
                    <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      Open Access
                    </span>
                  )}
                  {paper.doi && (
                    <span className="text-slate-500 truncate">DOI: {paper.doi}</span>
                  )}
                  {paper.citedByCount > 0 && (
                    <span className="ml-auto text-slate-500">
                      Cited by {paper.citedByCount}
                    </span>
                  )}
                </div>

                <h2 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                  <button
                    type="button"
                    onClick={() => setActivePaper(paper)}
                    className="text-left hover:text-blue-700 dark:hover:text-blue-300"
                  >
                    {paper.title}
                  </button>
                </h2>

                <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {paper.authors.join(', ')} &middot;{' '}
                  <span className="text-slate-500">
                    {paper.journalTitle} ({paper.year})
                  </span>
                </p>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
                  {paper.abstract[lang]}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActivePaper(paper)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{lang === 'id' ? 'Baca, Sitasi & Graf' : 'Read, Cite & Graph'}</span>
                  </button>

                  {paper.pdfUrl && (
                    <a
                      href={paper.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <span>PDF</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}

                  <a
                    href={paper.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    <span>DOI / Source</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    onClick={() => toggleMatrixPaper(paper)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      inMatrix
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{inMatrix ? 'In Matrix ✓' : '+ AI Matrix'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSavePaper(paper)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      saved
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{saved ? (lang === 'id' ? 'Tersimpan' : 'Saved') : lang === 'id' ? 'Simpan' : 'Save'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <PaperReaderModal
        paper={activePaper}
        onClose={() => setActivePaper(null)}
        onSelectRelatedDoi={(doi) => {
          setActivePaper(null);
          setQuery(doi);
          void runSearch(doi);
        }}
      />
    </JournalShell>
  );
}
