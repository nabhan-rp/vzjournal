'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import { VZ_ECOSYSTEM_LINKS } from '@/lib/hostRouter';
import { useJournal } from './JournalProvider';
import { JournalShell } from './JournalShell';
import { TurnstileWidget, type TurnstileWidgetHandle } from './TurnstileWidget';

interface PrecheckResult {
  overallScore: number;
  readinessLabel: string;
  recommendedJournalSlug: string;
  recommendedJournalTitle: string;
  imradChecks: Array<{
    section: string;
    passed: boolean;
    feedback: string;
  }>;
  aiSuggestions: string[];
}

export function PrecheckStudioView() {
  const { lang } = useJournal();
  const [title, setTitle] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [referencesText, setReferencesText] = useState('');
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);
  const [report, setReport] = useState<PrecheckResult | null>(null);
  const [editorialNote, setEditorialNote] = useState<string | null>(null);

  const handleLoadSample = () => {
    setTitle(
      'Evaluasi Arsitektur Penerbitan Jurnal Ilmiah Akses Terbuka Terdistribusi dan Efisiensi Indeksasi Open DOI',
    );
    setAbstractText(
      'Latar belakang: Platform penerbitan jurnal ilmiah tradisional sering mengalami lonjakan latensi saat menghadapi trafik perayap akademik dan akses pembaca serentak. Tujuan penelitian ini adalah mengevaluasi efisiensi pemisahan lapisan pembacaan katalog publik dengan alur editorial peer-review pada Open Journal Systems 3.6. Metode: Kami melakukan eksperimen beban terkontrol terhadap 10.000 permintaan campuran pembaca publik, OAI-PMH harvester, dan sesi editorial dibandingkan arsitektur server konvensional. Hasil: Sebanyak 96,4% permintaan publik berhasil dilayani dengan median waktu muat 19 ms serta meningkatkan efisiensi energi server editorial hingga 88%. Kesimpulan: Pemisahan jalur baca publik dan editorial terbukti mempertahankan kompatibilitas penuh OJS sekaligus meningkatkan skalabilitas repositori jurnal.',
    );
    setReferencesText(
      'Willinsky, J. (2005). Open Journal Systems. Library Hi Tech. https://doi.org/10.1108/07378830510636300\nPriem, J., Piwowar, H., & Orr, R. (2022). OpenAlex: A fully-open index of scholarly works. https://doi.org/10.48550/arXiv.2205.01833\nDunglas, K. (2024). Modern PHP Application Servers over Caddy. https://doi.org/10.5281/zenodo.10450112\nPutra, N. R. (2026). Zero-Credential Binding Interception. VZJCS. https://doi.org/10.62951/vzjcs.2026.3.4.101\nRahmawati, S. N. (2026). Citation-Grounded Literature Matrices. VZJDS. https://doi.org/10.62951/vzjds.2026.2.2.204',
    );
  };

  const handleAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !abstractText.trim() || !turnstileToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'precheck',
          lang,
          title,
          abstract: abstractText,
          references: referencesText,
          'cf-turnstile-response': turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        report?: PrecheckResult;
        aiEditorialNote?: string | null;
      } | null;
      if (!res.ok || data?.ok !== true) {
        setErrorMsg(
          data?.error ||
            (lang === 'id'
              ? 'Verifikasi keamanan gagal. Silakan selesaikan pemeriksaan lalu coba lagi.'
              : 'Security verification failed. Please complete the check and try again.'),
        );
        return;
      }
      if (data.report) setReport(data.report);
      setEditorialNote(data.aiEditorialNote ?? null);
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal memproses pemeriksaan naskah. Silakan coba lagi.'
          : 'Unable to process manuscript pre-check. Please try again.',
      );
    } finally {
      setLoading(false);
      turnstileRef.current?.reset();
    }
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

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-[#232732]">
          <div className="max-w-2xl">
            <p className="font-mono text-xs text-blue-700 dark:text-blue-400">
              Author Readiness Copilot &middot; IMRaD &amp; Crossref DOI Hygiene
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Pemeriksa Kesiapan Naskah Pra-Submit OJS'
                : 'AI Pre-Submission Manuscript Readiness Checker'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Uji kelengkapan struktur IMRaD (Introduction, Methods, Results, Discussion), panjang abstrak ideal, dan kebersihan DOI daftar pustaka sebelum mengirim naskah ke dewan editor OJS.'
                : 'Audit IMRaD abstract completeness, word count balance, and reference DOI links prior to submitting your manuscript to OJS peer review.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
          >
            {lang === 'id' ? 'Isi Contoh Naskah Lengkap' : 'Load Sample Manuscript'}
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Input Form */}
          <form
            onSubmit={handleAudit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-[#232732] dark:bg-[#13161C]"
          >
            <div>
              <label
                htmlFor="ms-title"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {lang === 'id' ? 'Judul Naskah Ilmiah' : 'Manuscript Title'} *
              </label>
              <input
                id="ms-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Masukkan judul lengkap makalah penelitian Anda...'
                    : 'Enter your full research manuscript title...'
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-[#FAFAFA] px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="ms-abstract"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {lang === 'id' ? 'Abstrak (150–250 kata disarankan)' : 'Abstract (150–250 words recommended)'} *
              </label>
              <textarea
                id="ms-abstract"
                rows={7}
                required
                value={abstractText}
                onChange={(e) => setAbstractText(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Tempel abstrak penelitian Anda yang memuat latar belakang, metode, hasil terukur, dan kesimpulan...'
                    : 'Paste your research abstract covering objective, methods, empirical results, and conclusions...'
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-[#FAFAFA] p-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="ms-refs"
                className="block text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {lang === 'id'
                  ? 'Daftar Pustaka (Opsional — 1 referensi per baris untuk cek DOI Crossref)'
                  : 'References (Optional — 1 entry per line for Crossref DOI audit)'}
              </label>
              <textarea
                id="ms-refs"
                rows={4}
                value={referencesText}
                onChange={(e) => setReferencesText(e.target.value)}
                placeholder="Author (2026). Title. Journal. https://doi.org/10.xxxx/..."
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-[#FAFAFA] p-3.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-white"
              />
            </div>

            <TurnstileWidget
              ref={turnstileRef}
              action="precheck"
              onTokenChange={setTurnstileToken}
              className="pt-1"
            />

            {errorMsg && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !turnstileToken}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              <FileCheck2 className="h-4 w-4" />
              <span>
                {loading
                  ? lang === 'id'
                    ? 'Menganalisis Kesiapan Naskah...'
                    : 'Auditing Manuscript Readiness...'
                  : lang === 'id'
                    ? 'Periksa Kesiapan Naskah Sekarang'
                    : 'Audit Manuscript Readiness'}
              </span>
            </button>
          </form>

          {/* Diagnostic Result Panel */}
          <div className="lg:col-span-5">
            {!report ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-[#2E3545] dark:bg-[#13161C]">
                <Sparkles className="mx-auto h-7 w-7 text-blue-600" />
                <p className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Hasil Audit Editorial Akan Muncul di Sini'
                    : 'Editorial Readiness Report Appears Here'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Klik "Isi Contoh Naskah Lengkap" di kanan atas untuk mencoba simulasi instan.'
                    : 'Click "Load Sample Manuscript" above for an instant preview.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#232732] dark:bg-[#13161C]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-[#1E232E]">
                  <div>
                    <p className="font-mono text-[11px] uppercase text-slate-500">
                      Readiness Score
                    </p>
                    <p className="mt-0.5 font-display text-sm font-bold text-slate-900 dark:text-white">
                      {report.readinessLabel}
                    </p>
                  </div>
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 font-mono text-lg font-extrabold text-white">
                    {report.overallScore}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {report.imradChecks.map((chk) => (
                    <div
                      key={chk.section}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-[#232732] dark:bg-[#0E1117]"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                        {chk.passed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
                        )}
                        <span>{chk.section}</span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-400">{chk.feedback}</p>
                    </div>
                  ))}
                </div>

                {editorialNote && (
                  <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3.5 text-xs dark:bg-purple-950/20">
                    <p className="font-mono text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                      ✨ {lang === 'id' ? 'Masukan Dewan Editor AI' : 'AI Editor-in-Chief Feedback'}
                    </p>
                    <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200">
                      {editorialNote}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
                  <p className="font-mono text-[10px] uppercase font-semibold text-emerald-800 dark:text-emerald-300">
                    {lang === 'id' ? 'Rekomendasi Jurnal Tujuan' : 'Recommended Target Venue'}
                  </p>
                  <p className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
                    {report.recommendedJournalTitle}
                  </p>
                  <a
                    href={`${VZ_ECOSYSTEM_LINKS.ojsEngine}/${report.recommendedJournalSlug}/about/submissions`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <span>
                      {lang === 'id' ? 'Lanjut Submit ke OJS Sekarang' : 'Proceed to OJS Submission'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </JournalShell>
  );
}
