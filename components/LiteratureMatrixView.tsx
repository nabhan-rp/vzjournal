'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { SEED_SCHOLARLY_PAPERS } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';
import { TurnstileWidget, type TurnstileWidgetHandle } from './TurnstileWidget';

interface SynthesizedRow {
  paperId: string;
  citationLabel: string;
  doi: string;
  methodology: string;
  keyFindings: string;
  researchGap: string;
}

export function LiteratureMatrixView() {
  const { lang, matrixPapers, toggleMatrixPaper, clearMatrix } = useJournal();
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const [rows, setRows] = useState<SynthesizedRow[]>([]);
  const [synthesis, setSynthesis] = useState<string>('');
  const [copiedMd, setCopiedMd] = useState(false);

  const handleRunSynthesis = async () => {
    if (matrixPapers.length === 0 || !turnstileToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'matrix',
          lang,
          'cf-turnstile-response': turnstileToken,
          papers: matrixPapers.map((p) => ({
            id: p.id,
            title: p.title,
            authors: p.authors,
            year: p.year,
            venue: p.journalTitle,
            doi: p.doi,
            abstract: p.abstract[lang],
            methodologySummary: p.methodologySummary,
            keyFindingsSummary: p.keyFindingsSummary,
            researchGapSummary: p.researchGapSummary,
          })),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        rows?: SynthesizedRow[];
        synthesis?: string;
      } | null;
      if (!res.ok || data?.ok !== true) {
        setErrorMsg(
          data?.error ||
            (lang === 'id'
              ? 'Verifikasi keamanan gagal. Silakan ulangi pemeriksaan.'
              : 'Security verification failed. Please retry verification.'),
        );
        return;
      }
      if (Array.isArray(data.rows)) setRows(data.rows);
      if (data.synthesis) setSynthesis(data.synthesis);
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal menjalankan sintesis matriks. Silakan coba lagi.'
          : 'Unable to run literature matrix synthesis. Please try again.',
      );
    } finally {
      setLoading(false);
      turnstileRef.current?.reset();
    }
  };

  const activeRows: SynthesizedRow[] =
    rows.length > 0
      ? rows
      : matrixPapers.map((p, idx) => ({
          paperId: p.id,
          citationLabel: `[${idx + 1}] ${p.authors[0] ?? 'Author'} (${p.year})`,
          doi: p.doi || 'Open Access',
          methodology: p.methodologySummary,
          keyFindings: p.keyFindingsSummary,
          researchGap: p.researchGapSummary,
        }));

  const buildMarkdownTable = (): string => {
    const header =
      '| Study | DOI | Methodology | Key Findings | Research Gap |\n| --- | --- | --- | --- | --- |';
    const bodyLines = activeRows.map(
      (r) =>
        `| ${r.citationLabel} | ${r.doi} | ${r.methodology.replace(/\|/g, '/')} | ${r.keyFindings.replace(/\|/g, '/')} | ${r.researchGap.replace(/\|/g, '/')} |`,
    );
    const synthSection = synthesis ? `\n\n### Literature Synthesis\n\n${synthesis}` : '';
    return `${header}\n${bodyLines.join('\n')}${synthSection}`;
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildMarkdownTable());
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownloadCsv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const csvLines = [
      'Study,DOI,Methodology,Key Findings,Research Gap',
      ...activeRows.map((r) =>
        [r.citationLabel, r.doi, r.methodology, r.keyFindings, r.researchGap]
          .map(esc)
          .join(','),
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vzjournal_literature_matrix.csv';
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

        <div className="mt-4 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-end dark:border-[#232732]">
          <div className="max-w-2xl">
            <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
              VZ Journal AI &middot; Citation-Grounded Synthesis
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
              AI Literature Matrix Studio
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Bandingkan hingga 6 makalah ilmiah secara berdampingan untuk memetakan metodologi, temuan empiris, dan celah riset (research gap) secara terstruktur.'
                : 'Compare up to 6 scholarly papers side-by-side to map methodologies, empirical findings, and research gaps without hallucinated DOIs.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TurnstileWidget
              ref={turnstileRef}
              action="matrix_synthesis"
              onTokenChange={setTurnstileToken}
            />

            <button
              type="button"
              onClick={handleRunSynthesis}
              disabled={loading || matrixPapers.length === 0 || !turnstileToken}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {loading
                  ? lang === 'id'
                    ? 'Menyusun Sintesis AI...'
                    : 'Synthesizing Matrix...'
                  : lang === 'id'
                    ? 'Jalankan Sintesis AI (70B)'
                    : 'Run AI Synthesis (70B)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyMarkdown}
              disabled={activeRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
            >
              {copiedMd ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMd ? 'Copied Markdown!' : 'Copy Markdown'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={activeRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
          >
            {errorMsg}
          </p>
        )}

        {/* Selected Papers Pills */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {matrixPapers.map((p, i) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-[#232732] dark:bg-[#13161C]"
            >
              <strong className="font-mono text-blue-600">[{i + 1}]</strong>
              <span className="max-w-[240px] truncate font-medium">{p.title}</span>
              <button
                type="button"
                onClick={() => toggleMatrixPaper(p)}
                aria-label="Remove paper"
                className="text-slate-400 hover:text-red-600"
              >
                &times;
              </button>
            </span>
          ))}

          {matrixPapers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearMatrix();
                setRows([]);
                setSynthesis('');
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === 'id' ? 'Kosongkan' : 'Clear All'}</span>
            </button>
          )}

          <Link
            href="/search"
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-500 hover:text-blue-700 dark:border-[#2E3545] dark:text-slate-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{lang === 'id' ? 'Tambah dari Open DOI Search' : 'Add from Open DOI Search'}</span>
          </Link>
        </div>

        {/* Empty State Helper */}
        {matrixPapers.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-[#2E3545] dark:bg-[#13161C]">
            <p className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Belum ada paper yang dipilih ke dalam Matriks'
                : 'No papers selected in your Literature Matrix yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {lang === 'id'
                ? 'Muat contoh klaster riset VZ di bawah ini atau tambahkan makalah apa pun dari pencarian Open DOI.'
                : 'Load the sample VZ research cluster below or add any paper from Open DOI Search.'}
            </p>
            <button
              type="button"
              onClick={() => {
                SEED_SCHOLARLY_PAPERS.slice(0, 3).forEach((p) => toggleMatrixPaper(p));
              }}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white dark:bg-white dark:text-slate-900"
            >
              {lang === 'id' ? 'Muat 3 Paper Contoh Sekarang' : 'Load 3 Sample Papers'}
            </button>
          </div>
        )}

        {/* AI Narrative Synthesis Output */}
        {synthesis && (
          <section className="mt-6 rounded-2xl border border-blue-500/30 bg-blue-500/5 p-6 dark:bg-blue-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                ✨ AI Literature Review Synthesis
              </p>
              <a
                href={VZ_ECOSYSTEM_LINKS.desk}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-300"
              >
                <span>{lang === 'id' ? 'Lanjutkan Menulis di VZ Desk' : 'Continue Drafting in VZ Desk'}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              {synthesis}
            </p>
          </section>
        )}

        {/* Structured Comparison Matrix Table */}
        {activeRows.length > 0 && (
          <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-[#232732] dark:bg-[#13161C]">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500 dark:border-[#232732] dark:bg-[#0E1117]">
                  <th className="p-4 w-48">{lang === 'id' ? 'Studi & DOI' : 'Study & DOI'}</th>
                  <th className="p-4">{lang === 'id' ? 'Metodologi & Desain' : 'Methodology & Design'}</th>
                  <th className="p-4">{lang === 'id' ? 'Temuan Empiris Utama' : 'Key Empirical Findings'}</th>
                  <th className="p-4">Research Gap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#232732]">
                {activeRows.map((row) => (
                  <tr key={row.paperId} className="align-top">
                    <td className="p-4">
                      <p className="font-display font-bold text-slate-900 dark:text-white">
                        {row.citationLabel}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-blue-600 dark:text-blue-400 break-all">
                        {row.doi}
                      </p>
                    </td>
                    <td className="p-4 leading-relaxed text-slate-700 dark:text-slate-300">
                      {row.methodology}
                    </td>
                    <td className="p-4 leading-relaxed text-slate-700 dark:text-slate-300">
                      {row.keyFindings}
                    </td>
                    <td className="p-4 leading-relaxed text-slate-600 dark:text-slate-400">
                      {row.researchGap}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </JournalShell>
  );
}
