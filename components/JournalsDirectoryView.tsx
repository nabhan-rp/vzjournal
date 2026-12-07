'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CheckCircle2, Database } from 'lucide-react';
import type { FlagshipJournal } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';

export function JournalsDirectoryView({
  journals,
  hyperdriveConnected,
}: {
  journals: FlagshipJournal[];
  hyperdriveConnected: boolean;
}) {
  const { lang } = useJournal();
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>('all');

  const disciplines = useMemo(() => {
    const set = new Set(journals.map((j) => j.discipline));
    return ['all', ...Array.from(set)];
  }, [journals]);

  const filtered = useMemo(
    () =>
      selectedDiscipline === 'all'
        ? journals
        : journals.filter((j) => j.discipline === selectedDiscipline),
    [journals, selectedDiscipline],
  );

  return (
    <JournalShell>
      <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'id' ? 'Kembali ke Beranda Portal' : 'Back to Portal Home'}</span>
        </Link>

        <div className="mt-4 flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end dark:border-[#232732]">
          <div>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              journal.vz.gay &rarr; ojs.journal.vz.gay &middot; Diamond Open Access
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Direktori Jurnal Ilmiah Ekosistem VZ'
                : 'VZ Ecosystem Peer-Reviewed Journals Directory'}
            </h1>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-700 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300">
            <Database className="h-3.5 w-3.5 text-blue-600" />
            <span>
              {hyperdriveConnected
                ? 'Hyperdrive MySQL Sync: Connected'
                : 'Edge D1 Catalog Active'}
            </span>
          </span>
        </div>

        {/* Discipline Filter Pills */}
        <div className="mt-5 flex flex-wrap gap-2">
          {disciplines.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDiscipline(d)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedDiscipline === d
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-300'
              }`}
            >
              {d === 'all' ? (lang === 'id' ? 'Semua Rumpun Ilmu' : 'All Disciplines') : d}
            </button>
          ))}
        </div>

        <div className="mt-6 space-y-5">
          {filtered.map((j) => (
            <article
              key={j.slug}
              className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 dark:border-[#232732] dark:bg-[#13161C]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="rounded-lg px-3 py-1 font-mono text-xs font-bold text-white"
                    style={{ backgroundColor: j.accentHex }}
                  >
                    {j.acronym}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    e-ISSN {j.eIssn} &middot; {j.frequency}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>IDR 0 APC &middot; CC BY 4.0</span>
                </span>
              </div>

              <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                {j.title[lang]}
              </h2>
              <p className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                {j.tagline[lang]}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {j.scope[lang]}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs sm:grid-cols-4 dark:border-[#1E232E] dark:bg-[#0E1117]">
                <div>
                  <p className="font-mono text-[10px] uppercase text-slate-500">Editor-in-Chief</p>
                  <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                    {j.editorInChief}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-slate-500">
                    {lang === 'id' ? 'Keputusan Awal' : 'First Decision'}
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                    ~{j.avgFirstDecisionDays} {lang === 'id' ? 'Hari' : 'Days'}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-slate-500">Acceptance Rate</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                    {j.acceptanceRatePct}%
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-slate-500">Current Issue</p>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                    {j.currentIssueLabel}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {j.indexedIn.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-full border border-slate-200 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-[#2A303D] dark:text-slate-300"
                    >
                      {badge}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/precheck"
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    {lang === 'id' ? 'Uji Abstrak Sebelum Kirim' : 'Pre-Check Manuscript'}
                  </Link>
                  <a
                    href={j.ojsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <span>{lang === 'id' ? 'Buka Ruang Jurnal OJS' : 'Open OJS Journal'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </JournalShell>
  );
}
