'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Lang } from '@/lib/hostRouter';
import type { ScholarlyPaper } from '@/lib/seedCatalog';

export interface PortalAuthUser {
  sub: string;
  username: string;
  name: string;
  email: string;
  vzMail: string;
  orcid: string | null;
}

export interface PortalScholarMatch {
  matched: boolean;
  roles: Array<'author' | 'reviewer'>;
  ojsUsername: string | null;
  orcid: string | null;
  authoredSubmissionsCount: number;
  activeReviewsCount: number;
  completedReviewsCount: number;
  catalogArticlesCount: number;
  savedShelfCount: number;
}

interface JournalContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  activeHost: string;
  authUser: PortalAuthUser | null;
  scholarMatch: PortalScholarMatch | null;
  authLoading: boolean;
  lookupOrcid: (orcid: string) => Promise<void>;
  savedPapers: ScholarlyPaper[];
  isPaperSaved: (paperId: string) => boolean;
  toggleSavePaper: (paper: ScholarlyPaper) => void;
  paperNotes: Record<string, string>;
  updatePaperNote: (paperId: string, note: string) => void;
  matrixPapers: ScholarlyPaper[];
  isInMatrix: (paperId: string) => boolean;
  toggleMatrixPaper: (paper: ScholarlyPaper) => void;
  clearMatrix: () => void;
}

const JournalContext = createContext<JournalContextValue | null>(null);

const THEME_KEY = 'vz_journal_theme';
const LANG_KEY = 'vz_journal_lang';
const SHELF_KEY = 'vz_journal_shelf_v1';
const NOTES_KEY = 'vz_journal_notes_v1';
const MATRIX_KEY = 'vz_journal_matrix_v1';
const OWNER_KEY = 'vz_journal_owner_id';

function ensureClientOwnerId(): string {
  try {
    const existing = localStorage.getItem(OWNER_KEY);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? `vz-${crypto.randomUUID()}`
        : `vz-${Date.now().toString(36)}`;
    localStorage.setItem(OWNER_KEY, generated);
    return generated;
  } catch {
    return '';
  }
}

export function JournalProvider({
  initialHost = 'journal.vz.gay',
  initialMatrixPapers = [],
  children,
}: {
  initialHost?: string;
  initialMatrixPapers?: ScholarlyPaper[];
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>('id');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [savedPapers, setSavedPapers] = useState<ScholarlyPaper[]>([]);
  const [paperNotes, setPaperNotes] = useState<Record<string, string>>({});
  const [matrixPapers, setMatrixPapers] = useState<ScholarlyPaper[]>(initialMatrixPapers);
  const [authUser, setAuthUser] = useState<PortalAuthUser | null>(null);
  const [scholarMatch, setScholarMatch] = useState<PortalScholarMatch | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  useEffect(() => {
    try {
      const savedLang = localStorage.getItem(LANG_KEY);
      if (savedLang === 'en' || savedLang === 'id') {
        setLangState(savedLang);
      }

      const savedTheme =
        localStorage.getItem(THEME_KEY) || localStorage.getItem('vz_library_theme');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const resolvedTheme =
        savedTheme === 'dark' || (!savedTheme && prefersDark) ? 'dark' : 'light';
      setTheme(resolvedTheme);
      document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');

      const rawShelf = localStorage.getItem(SHELF_KEY);
      if (rawShelf) {
        const parsed = JSON.parse(rawShelf) as ScholarlyPaper[];
        if (Array.isArray(parsed)) setSavedPapers(parsed);
      }

      const rawNotes = localStorage.getItem(NOTES_KEY);
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes) as Record<string, string>;
        if (parsed && typeof parsed === 'object') setPaperNotes(parsed);
      }

      const rawMatrix = localStorage.getItem(MATRIX_KEY);
      if (rawMatrix) {
        const parsed = JSON.parse(rawMatrix) as ScholarlyPaper[];
        if (Array.isArray(parsed) && parsed.length > 0) setMatrixPapers(parsed);
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }

    let cancelled = false;
    void fetch('/api/auth/session', { credentials: 'include' })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{
              authenticated?: boolean;
              user?: PortalAuthUser | null;
              scholarMatch?: PortalScholarMatch | null;
            }>)
          : null,
      )
      .then((data) => {
        if (cancelled) return;
        if (data?.authenticated && data.user) {
          setAuthUser(data.user);
          setScholarMatch(data.scholarMatch ?? null);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const lookupOrcid = useCallback(async (orcid: string) => {
    const cleaned = orcid.trim();
    const url = cleaned
      ? `/api/auth/session?orcid=${encodeURIComponent(cleaned)}`
      : '/api/auth/session';
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      authenticated?: boolean;
      user?: PortalAuthUser | null;
      scholarMatch?: PortalScholarMatch | null;
    };
    if (data?.authenticated && data.user) {
      setAuthUser(data.user);
      setScholarMatch(data.scholarMatch ?? null);
    }
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, [authUser]);

  const isPaperSaved = useCallback(
    (paperId: string) => savedPapers.some((p) => p.id === paperId),
    [savedPapers],
  );

  const toggleSavePaper = useCallback((paper: ScholarlyPaper) => {
    setSavedPapers((prev) => {
      const exists = prev.some((p) => p.id === paper.id);
      const next = exists ? prev.filter((p) => p.id !== paper.id) : [paper, ...prev];
      try {
        localStorage.setItem(SHELF_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }

      // Sync saved shelf asynchronously to portal storage
      const ownerKey = authUser?.sub || ensureClientOwnerId();
      if (ownerKey) {
        if (exists) {
          void fetch(
            `/api/shelf?owner=${encodeURIComponent(ownerKey)}&paperId=${encodeURIComponent(paper.id)}`,
            { method: 'DELETE' },
          ).catch(() => undefined);
        } else {
          void fetch('/api/shelf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ownerKey,
              paperId: paper.id,
              doi: paper.doi,
              title: paper.title,
              authors: paper.authors.join(', '),
              venue: paper.journalTitle,
              year: paper.year,
              url: paper.url,
              pdfUrl: paper.pdfUrl,
            }),
          }).catch(() => undefined);
        }
      }

      return next;
    });
  }, [authUser]);

  const updatePaperNote = useCallback((paperId: string, note: string) => {
    setPaperNotes((prev) => {
      const next = { ...prev, [paperId]: note };
      try {
        localStorage.setItem(NOTES_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, [authUser]);

  const isInMatrix = useCallback(
    (paperId: string) => matrixPapers.some((p) => p.id === paperId),
    [matrixPapers],
  );

  const toggleMatrixPaper = useCallback((paper: ScholarlyPaper) => {
    setMatrixPapers((prev) => {
      const exists = prev.some((p) => p.id === paper.id);
      const next = exists
        ? prev.filter((p) => p.id !== paper.id)
        : [...prev.slice(-5), paper];
      try {
        localStorage.setItem(MATRIX_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, [authUser]);

  const clearMatrix = useCallback(() => {
    setMatrixPapers([]);
    try {
      localStorage.removeItem(MATRIX_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const value = useMemo<JournalContextValue>(
    () => ({
      lang,
      setLang,
      theme,
      toggleTheme,
      activeHost: initialHost,
      authUser,
      scholarMatch,
      authLoading,
      lookupOrcid,
      savedPapers,
      isPaperSaved,
      toggleSavePaper,
      paperNotes,
      updatePaperNote,
      matrixPapers,
      isInMatrix,
      toggleMatrixPaper,
      clearMatrix,
    }),
    [
      lang,
      setLang,
      theme,
      toggleTheme,
      initialHost,
      authUser,
      scholarMatch,
      authLoading,
      lookupOrcid,
      savedPapers,
      isPaperSaved,
      toggleSavePaper,
      paperNotes,
      updatePaperNote,
      matrixPapers,
      isInMatrix,
      toggleMatrixPaper,
      clearMatrix,
    ],
  );

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal(): JournalContextValue {
  const ctx = useContext(JournalContext);
  if (!ctx) {
    throw new Error('useJournal must be used within a JournalProvider');
  }
  return ctx;
}
