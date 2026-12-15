'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  GitBranch,
  Link2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  datasetToCsvString,
  formatSingleCitation,
  paperToCitatable,
} from '@/lib/citationEngine';
import type { CitationStyle, ScholarlyPaper } from '@/lib/seedCatalog';
import { useJournal } from './JournalProvider';
import { TurnstileWidget, type TurnstileWidgetHandle } from './TurnstileWidget';

type ReaderTab = 'focus' | 'flipbook' | 'graph' | 'cite-data';

export function PaperReaderModal({
  paper,
  initialTab = 'focus',
  onClose,
  onSelectRelatedDoi,
}: {
  paper: ScholarlyPaper | null;
  initialTab?: ReaderTab;
  onClose: () => void;
  onSelectRelatedDoi?: (doi: string) => void;
}) {
  const {
    lang,
    isPaperSaved,
    toggleSavePaper,
    paperNotes,
    updatePaperNote,
    isInMatrix,
    toggleMatrixPaper,
  } = useJournal();

  const [activeTab, setActiveTab] = useState<ReaderTab>(initialTab);
  const [spreadIdx, setSpreadIdx] = useState(0);
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('apa');
  const [copiedCite, setCopiedCite] = useState(false);
  const [shortlink, setShortlink] = useState<string>('');
  const [shortlinkError, setShortlinkError] = useState<string | null>(null);
  const [shortlinkLoading, setShortlinkLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const shortlinkTurnstileRef = useRef<TurnstileWidgetHandle>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
    setSpreadIdx(0);
    setShortlink('');
    setShortlinkError(null);
    setTurnstileToken('');
    setIsSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [paper, initialTab]);

  // Clean up SpeechSynthesis and keyboard listener reliably on unmount
  useEffect(() => {
    if (!paper) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (activeTab === 'flipbook') {
        if (e.key === 'ArrowRight') {
          setSpreadIdx((prev) => Math.min(flipbookPages.length - 1, prev + 1));
        } else if (e.key === 'ArrowLeft') {
          setSpreadIdx((prev) => Math.max(0, prev - 1));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  });

  const flipbookPages = useMemo(() => {
    if (!paper) return [];
    const coverCard = `${paper.journalTitle} (${paper.volumeIssue})\n\n${paper.title}\n\n${paper.authors.join(', ')}\n\nDOI: ${paper.doi || 'Open Access'}`;
    const bodyPages =
      paper.pages && paper.pages.length > 0 ? paper.pages : [paper.abstract[lang]];
    const summaryPage = `METODOLOGI:\n${paper.methodologySummary}\n\nTEMUAN KUNCI:\n${paper.keyFindingsSummary}\n\nRESEARCH GAP:\n${paper.researchGapSummary}`;
    return [coverCard, ...bodyPages, summaryPage];
  }, [paper, lang]);

  if (!paper) return null;

  const saved = isPaperSaved(paper.id);
  const inMatrix = isInMatrix(paper.id);
  const noteValue = paperNotes[paper.id] ?? '';
  const formattedCite = formatSingleCitation(paperToCitatable(paper), citationStyle);

  const handleToggleAudioAbstract = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(
      `${paper.title}. ${paper.abstract[lang]}`,
    );
    utterance.lang = lang === 'id' ? 'id-ID' : 'en-US';
    utterance.rate = 1.0;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleCopyCite = async () => {
    try {
      await navigator.clipboard.writeText(formattedCite);
      setCopiedCite(true);
      setTimeout(() => setCopiedCite(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleGenerateShortlink = async () => {
    if (!turnstileToken) return;
    setShortlinkLoading(true);
    setShortlinkError(null);
    try {
      const res = await fetch('/api/shortlink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: paper.doi ? `https://doi.org/${paper.doi}` : paper.url,
          'cf-turnstile-response': turnstileToken,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        shortUrl?: string;
      } | null;
      if (!res.ok || data?.ok !== true || !data.shortUrl) {
        setShortlinkError(
          data?.error ||
            (lang === 'id'
              ? 'Verifikasi keamanan gagal. Silakan ulangi pembuatan shortlink.'
              : 'Security verification failed. Please retry shortlink creation.'),
        );
        return;
      }
      setShortlink(data.shortUrl);
    } catch {
      setShortlinkError(
        lang === 'id'
          ? 'Gagal membuat tautan pendek. Silakan coba lagi.'
          : 'Unable to create shortlink. Please try again.',
      );
    } finally {
      setShortlinkLoading(false);
      shortlinkTurnstileRef.current?.reset();
    }
  };

  const handleDownloadDatasetCsv = () => {
    if (!paper.dataset) return;
    const csv = datasetToCsvString(paper.dataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = paper.dataset.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
  };

  const citesNodes = (paper.citationNetwork ?? []).filter((n) => n.relation === 'cites');
  const citedByNodes = (paper.citationNetwork ?? []).filter((n) => n.relation === 'cited-by');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={paper.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#232732] dark:bg-[#13161C]">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-[#232732]">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {paper.journalTitle} &middot; {paper.volumeIssue} &middot;{' '}
              {paper.doi ? `DOI: ${paper.doi}` : 'Open Access'}
            </p>
            <h2 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white truncate">
              {paper.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleMatrixPaper(paper)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                inMatrix
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{inMatrix ? 'In AI Matrix' : '+ AI Matrix'}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleSavePaper(paper)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                saved
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#2A303D] dark:bg-[#191E28] dark:text-slate-200'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{saved ? (lang === 'id' ? 'Tersimpan' : 'Saved') : lang === 'id' ? 'Simpan' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#2A303D] dark:text-slate-300 dark:hover:bg-[#191E28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/80 px-5 dark:border-[#232732] dark:bg-[#0E1117]">
          {(
            [
              {
                id: 'focus',
                label: lang === 'id' ? '📖 Ruang Baca & Audio' : '📖 Focus Reader & Audio',
              },
              {
                id: 'flipbook',
                label: lang === 'id' ? '📚 3D Issue Flipbook' : '📚 3D Issue Flipbook',
              },
              {
                id: 'graph',
                label: lang === 'id' ? '🕸️ Peta Jaringan Sitasi' : '🕸️ Citation Network Graph',
              },
              {
                id: 'cite-data',
                label:
                  lang === 'id'
                    ? `🧪 Sitasi & Dataset${paper.dataset ? ' (CSV)' : ''}`
                    : `🧪 Cite & Dataset${paper.dataset ? ' (CSV)' : ''}`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 px-4 py-3 text-xs font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* TAB 1: SPLIT FOCUS READER + AUDIO ABSTRACT + RESEARCH NOTES */}
          {activeTab === 'focus' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {paper.licenseLabel}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-[#191E28] dark:text-slate-300">
                    {paper.sectionLabel}
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleAudioAbstract}
                    className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-0.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300"
                  >
                    {isSpeaking ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Hentikan Audio' : 'Stop Audio'}</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{lang === 'id' ? 'Dengarkan Abstrak' : 'Listen to Abstract'}</span>
                      </>
                    )}
                  </button>
                </div>

                <h3 className="mt-3 font-display text-xl font-bold leading-snug text-slate-900 dark:text-white">
                  {paper.title}
                </h3>
                {paper.subtitle && (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {paper.subtitle}
                  </p>
                )}
                <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {paper.authors.join(' · ')} ({paper.year})
                </p>

                <div className="reading-measure mt-5 space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#232732] dark:bg-[#0E1117]">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {lang === 'id' ? 'Abstrak' : 'Abstract'}
                    </p>
                    <p className="mt-2 leading-relaxed">{paper.abstract[lang]}</p>
                  </div>

                  {paper.pages.map((para, i) => (
                    <p key={i} className="leading-relaxed">
                      {para}
                    </p>
                  ))}
                </div>
              </div>

              {/* Right Column: Structured Highlights, Links & Personal Research Notes */}
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#232732] dark:bg-[#0E1117]">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {lang === 'id' ? 'Ringkasan IMRaD Cepat' : 'Structured IMRaD Digest'}
                  </p>
                  <dl className="mt-3 space-y-2.5 text-xs">
                    <div>
                      <dt className="font-semibold text-slate-900 dark:text-white">
                        {lang === 'id' ? 'Metodologi' : 'Methodology'}
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-400">
                        {paper.methodologySummary}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-900 dark:text-white">
                        {lang === 'id' ? 'Temuan Kunci' : 'Key Findings'}
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-400">
                        {paper.keyFindingsSummary}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-slate-900 dark:text-white">
                        Research Gap
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-400">
                        {paper.researchGapSummary}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-col gap-2">
                  <a
                    href={paper.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <span>
                      {paper.source === 'vz-ojs'
                        ? lang === 'id'
                          ? 'Buka Halaman Artikel di OJS'
                          : 'Open Article in OJS'
                        : lang === 'id'
                          ? 'Buka Sumber Penerbit / DOI'
                          : 'Open Publisher / DOI Page'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                  {paper.pdfUrl && (
                    <a
                      href={paper.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{lang === 'id' ? 'Buka PDF Galley Asli' : 'Open Full-Text PDF'}</span>
                    </a>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-4 dark:border-[#232732]">
                  <label
                    htmlFor="vz-paper-note-input"
                    className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {lang === 'id' ? 'Catatan Riset Pribadi' : 'Personal Research Notes'}
                  </label>
                  <textarea
                    id="vz-paper-note-input"
                    rows={4}
                    value={noteValue}
                    onChange={(e) => updatePaperNote(paper.id, e.target.value)}
                    placeholder={
                      lang === 'id'
                        ? 'Tulis kutipan penting atau ide sintesis untuk skripsi/riset Anda...'
                        : 'Write key quotes or synthesis notes for your manuscript...'
                    }
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none dark:border-[#2A303D] dark:bg-[#0E1117] dark:text-slate-200"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: 3D PAGINATED ISSUE FLIPBOOK */}
          {activeTab === 'flipbook' && (
            <div className="flex flex-col items-center">
              <div
                className="relative w-full max-w-3xl rounded-2xl border border-slate-300 bg-gradient-to-br from-amber-50/70 via-white to-slate-100 p-6 sm:p-10 shadow-xl transition-transform duration-300 dark:border-[#2E3545] dark:from-[#161A23] dark:via-[#13161C] dark:to-[#0E1117]"
                style={{ perspective: '1200px' }}
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3 font-mono text-[11px] text-slate-500 dark:border-[#232732]">
                  <span>{paper.journalTitle}</span>
                  <span>
                    {lang === 'id' ? 'Halaman' : 'Page'} {spreadIdx + 1} / {flipbookPages.length}
                  </span>
                </div>

                <div className="min-h-[260px] py-6 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {flipbookPages[spreadIdx]}
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-[#232732]">
                  <button
                    type="button"
                    disabled={spreadIdx === 0}
                    onClick={() => setSpreadIdx((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 disabled:opacity-40 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{lang === 'id' ? 'Sebelumnya' : 'Previous'}</span>
                  </button>

                  <span className="font-mono text-[11px] text-slate-500">
                    {paper.doi || paper.volumeIssue}
                  </span>

                  <button
                    type="button"
                    disabled={spreadIdx >= flipbookPages.length - 1}
                    onClick={() =>
                      setSpreadIdx((p) => Math.min(flipbookPages.length - 1, p + 1))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 disabled:opacity-40 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    <span>{lang === 'id' ? 'Halaman Berikutnya' : 'Next Page'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INTERACTIVE CITATION & TOPIC NETWORK GRAPH */}
          {activeTab === 'graph' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Peta Keterkaitan Literatur & Jaringan Sitasi'
                      : 'Interactive Citation & Literature Lineage Graph'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Kiri: referensi terdahulu yang diacu makalah ini · Tengah: makalah fokus · Kanan: studi baru yang mengutip makalah ini.'
                      : 'Left: foundational works cited by this paper · Center: focal paper · Right: newer works citing this paper.'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-3 py-1 font-mono text-xs font-semibold text-blue-700 dark:text-blue-300">
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>{paper.citedByCount} Cited By</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-center rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-[#232732] dark:bg-[#0E1117]">
                {/* Prior References Column */}
                <div className="space-y-3">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {lang === 'id' ? '← Referensi Acuan (References)' : '← Prior References'}
                  </p>
                  {citesNodes.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-[#2A303D]">
                      {lang === 'id'
                        ? 'Metadata daftar acuan terbuka tersedia pada PDF lengkap / Crossref.'
                        : 'Reference lineage available in full-text PDF / Crossref record.'}
                    </p>
                  ) : (
                    citesNodes.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => onSelectRelatedDoi?.(node.doi)}
                        className="w-full text-left rounded-xl border border-slate-200 bg-white p-3 transition hover:border-blue-500 dark:border-[#232732] dark:bg-[#13161C]"
                      >
                        <p className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                          {node.year} &middot; {node.doi}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                          {node.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{node.authors}</p>
                      </button>
                    ))
                  )}
                </div>

                {/* Focal Paper Center Node */}
                <div className="rounded-2xl border-2 border-blue-600 bg-white p-4 shadow-md dark:border-blue-500 dark:bg-[#161B24]">
                  <span className="rounded-full bg-blue-600 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    FOCAL PAPER
                  </span>
                  <p className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                    {paper.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {paper.authors.join(', ')} ({paper.year})
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-blue-700 dark:text-blue-300 break-all">
                    {paper.doi || paper.journalTitle}
                  </p>
                </div>

                {/* Cited-By Column */}
                <div className="space-y-3">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {lang === 'id' ? 'Dikutip Oleh (Cited By) →' : 'Cited By Newer Works →'}
                  </p>
                  {citedByNodes.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-[#2A303D]">
                      {paper.citedByCount > 0
                        ? `${paper.citedByCount} sitasi tercatat di Crossref / OpenAlex.`
                        : lang === 'id'
                          ? 'Publikasi baru — pantau pertumbuhan sitasi lewat Open DOI.'
                          : 'Recent publication — citation tracking active via Open DOI.'}
                    </p>
                  ) : (
                    citedByNodes.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => onSelectRelatedDoi?.(node.doi)}
                        className="w-full text-left rounded-xl border border-emerald-200 bg-white p-3 transition hover:border-emerald-500 dark:border-emerald-900/50 dark:bg-[#13161C]"
                      >
                        <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                          {node.year} &middot; {node.doi}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                          {node.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{node.authors}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: VZ CITE GENERATOR, SHORTLINK imy.li & OPEN DATASET CSV */}
          {activeTab === 'cite-data' && (
            <div className="space-y-6">
              {/* Citation Box */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#232732] dark:bg-[#0E1117]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    VZ Cite — {lang === 'id' ? 'Ekspor Sitasi Instan' : 'Instant Citation Export'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(['apa', 'ieee', 'mla', 'chicago', 'bibtex', 'ris'] as const).map(
                      (style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => setCitationStyle(style)}
                          className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-semibold uppercase ${
                            citationStyle === style
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'border border-slate-200 bg-white text-slate-600 dark:border-[#2A303D] dark:bg-[#13161C] dark:text-slate-300'
                          }`}
                        >
                          {style}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800 whitespace-pre-wrap dark:border-[#232732] dark:bg-[#13161C] dark:text-slate-200">
                  {formattedCite}
                </pre>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyCite}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    {copiedCite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCite ? 'Copied!' : lang === 'id' ? 'Salin Sitasi' : 'Copy Citation'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleGenerateShortlink}
                    disabled={shortlinkLoading || !turnstileToken}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-[#2E3545] dark:bg-[#191E28] dark:text-slate-200"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>
                      {shortlinkLoading
                        ? '...'
                        : shortlink
                          ? shortlink
                          : lang === 'id'
                            ? 'Buat Shortlink imy.li'
                            : 'Create imy.li Shortlink'}
                    </span>
                  </button>
                </div>

                <div className="mt-3">
                  <TurnstileWidget
                    ref={shortlinkTurnstileRef}
                    action="create_shortlink"
                    onTokenChange={setTurnstileToken}
                  />
                  {shortlinkError && (
                    <p
                      role="alert"
                      className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      {shortlinkError}
                    </p>
                  )}
                </div>
              </div>

              {/* Open Dataset Table Preview */}
              {paper.dataset && (
                <div className="rounded-xl border border-slate-200 p-4 dark:border-[#232732]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                      <div>
                        <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {paper.dataset.filename}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {paper.dataset.license} &middot; Updated {paper.dataset.updatedAt}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadDatasetCsv}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download CSV</span>
                    </button>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 dark:border-[#232732]">
                          {paper.dataset.columns.map((col) => (
                            <th key={col.key} className="py-2 pr-4 font-semibold">
                              {col.label}
                              {col.unit ? ` (${col.unit})` : ''}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                        {paper.dataset.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {paper.dataset!.columns.map((col) => (
                              <td
                                key={col.key}
                                className={`py-2 pr-4 ${col.numeric ? 'font-mono tabular-nums' : ''}`}
                              >
                                {row[col.key]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
