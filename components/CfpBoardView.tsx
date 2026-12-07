'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CalendarClock, CheckCircle2 } from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import type { CallForPapersItem } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';

function computeDaysRemaining(deadlineIso: string): number {
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

export function CfpBoardView({ items }: { items: CallForPapersItem[] }) {
  const { lang } = useJournal();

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
          <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
            Diamond Open Access &middot; Zero Article Processing Charges (IDR 0)
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Call for Papers &amp; Special Issues
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Daftar undangan pengiriman naskah edisi reguler dan edisi khusus pada jurnal resmi ekosistem VZ. Seluruh naskah melalui proses blind peer-review di ojs.journal.vz.gay dan memperoleh DOI resmi.'
              : 'Active regular and special issue manuscript calls across VZ peer-reviewed journals. Every accepted paper undergoes blind peer review on ojs.journal.vz.gay with permanent DOI registration.'}
          </p>
        </div>

        <div className="mt-6 space-y-5">
          {items.map((cfp) => {
            const daysLeft = computeDaysRemaining(cfp.submissionDeadline);
            return (
              <article
                key={cfp.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 dark:border-[#232732] dark:bg-[#13161C]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {cfp.journalTitle}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3 py-1 font-mono text-xs font-semibold text-amber-800 dark:text-amber-300">
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>
                        Deadline: {cfp.submissionDeadline} ({daysLeft}d)
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-3 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{cfp.apcFeeLabel}</span>
                    </span>
                  </div>
                </div>

                <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {cfp.issueTheme[lang]}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {cfp.summary[lang]}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {cfp.topics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[11px] text-slate-700 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-300"
                    >
                      {topic}
                    </span>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs dark:border-[#1E232E]">
                  <div className="text-slate-500 dark:text-slate-400">
                    <strong>Editors:</strong> {cfp.guestEditors} &middot;{' '}
                    <strong>Target:</strong> {cfp.publicationTarget}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`${VZ_ECOSYSTEM_LINKS.desk}?template=${encodeURIComponent(cfp.vzDeskTemplate)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                    >
                      <span>{lang === 'id' ? 'Buat Draf di VZ Desk' : 'Write in VZ Desk'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                    <Link
                      href="/precheck"
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                    >
                      {lang === 'id' ? 'Uji Abstrak IMRaD' : 'Pre-Check Abstract'}
                    </Link>
                    <a
                      href={`${VZ_ECOSYSTEM_LINKS.ojsEngine}/${cfp.journalSlug}/about/submissions`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      <span>{lang === 'id' ? 'Submit Naskah ke OJS' : 'Submit to OJS'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </JournalShell>
  );
}
