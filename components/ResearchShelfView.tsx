'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  formatBatchBibliography,
  paperToCitatable,
} from '@/lib/citationEngine';
import type { CitationStyle, ScholarlyPaper } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';
import { PaperReaderModal } from './PaperReaderModal';

export function ResearchShelfView() {
  const {
    lang,
    savedPapers,
    toggleSavePaper,
    paperNotes,
    isInMatrix,
    toggleMatrixPaper,
  } = useJournal();

  const [batchStyle, setBatchStyle] = useState<CitationStyle>('bibtex');
  const [copiedBatch, setCopiedBatch] = useState(false);
  const [activePaper, setActivePaper] = useState<ScholarlyPaper | null>(null);

  const batchOutput = useMemo(
    () => formatBatchBibliography(savedPapers.map(paperToCitatable), batchStyle),
    [savedPapers, batchStyle],
  );

  const handleCopyBatch = async () => {
    if (!batchOutput) return;
    try {
      await navigator.clipboard.writeText(batchOutput);
      setCopiedBatch(true);
      setTimeout(() => setCopiedBatch(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownloadBibliographyFile = () => {
    if (!batchOutput) return;
    const ext = batchStyle === 'bibtex' ? 'bib' : batchStyle === 'ris' ? 'ris' : 'txt';
    const mime =
      batchStyle === 'bibtex'
        ? 'application/x-bibtex;charset=utf-8'
        : batchStyle === 'ris'
          ? 'application/x-research-info-systems;charset=utf-8'
          : 'text/plain;charset=utf-8';
    const blob = new Blob([batchOutput], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vzjournal_bibliography.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <JournalShell>
      <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Kembali ke Portal' : 'Back to Portal'}</span>
        </Link>

        <div className="mt-4 border-b border-slate-200 pb-6 dark:border-[#232732]">
          <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
            {lang === 'id' ? 'Rak Riset Tersinkronisasi' : 'Synced Research Shelf'} &middot; Zotero / Mendeley / LaTeX Batch Exporter
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? 'Rak Koleksi Riset & Ekspor Daftar Pustaka Massal'
              : 'Personal Research Shelf & Batch Bibliography Studio'}
          </h1>
        </div>

        {savedPapers.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-[#2E3545] dark:bg-[#13161C]">
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Rak Riset Anda Masih Kosong'
                : 'Your Research Shelf is Empty'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {lang === 'id'
                ? 'Simpan artikel dari beranda atau pencarian Open DOI untuk mengekspor daftar pustaka .bib / .ris sekaligus.'
                : 'Bookmark articles from the portal or Open DOI Search to batch-export .bib / .ris bibliographies.'}
            </p>
            <Link
              href="/search"
              className="mt-4 inline-flex rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
            >
              {lang === 'id' ? 'Cari Jurnal & Open DOI' : 'Browse Open DOI Works'}
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Saved Items List */}
            <div className="space-y-4 lg:col-span-7">
              {savedPapers.map((paper) => {
                const note = paperNotes[paper.id];
                const inMatrix = isInMatrix(paper.id);
                return (
                  <article
                    key={paper.id}
                    className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#232732] dark:bg-[#13161C]"
                  >
                    <p className="font-mono text-[11px] text-slate-500">
                      {paper.journalTitle} ({paper.year}) &middot; {paper.doi || 'Open Access'}
                    </p>
                    <h2 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                      {paper.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {paper.authors.join(', ')}
                    </p>

                    {note && (
                      <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <strong className="font-mono text-[10px] uppercase">Note:</strong> {note}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePaper(paper)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Baca & Catatan' : 'Read & Notes'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleMatrixPaper(paper)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          inMatrix
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{inMatrix ? 'In Matrix ✓' : '+ AI Matrix'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleSavePaper(paper)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Hapus' : 'Remove'}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Batch Bibliography Exporter */}
            <div className="lg:col-span-5">
              <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#232732] dark:bg-[#13161C]">
                <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? `Ekspor Massal (${savedPapers.length} Makalah)`
                    : `Batch Export (${savedPapers.length} Papers)`}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(['bibtex', 'ris', 'apa', 'ieee', 'mla', 'chicago'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setBatchStyle(st)}
                        className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold uppercase ${
                          batchStyle === st
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-[#2A303D] dark:bg-[#0E1117] dark:text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    ),
                  )}
                </div>

                <pre className="mt-3 max-h-80 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 whitespace-pre-wrap dark:border-[#232732] dark:bg-[#0E1117] dark:text-slate-200">
                  {batchOutput}
                </pre>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBatch}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    {copiedBatch ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedBatch ? 'Copied!' : lang === 'id' ? 'Salin Semua' : 'Copy All'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadBibliographyFile}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-600 bg-blue-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      Download .{batchStyle === 'bibtex' ? 'bib' : batchStyle === 'ris' ? 'ris' : 'txt'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <PaperReaderModal paper={activePaper} onClose={() => setActivePaper(null)} />
    </JournalShell>
  );
}
