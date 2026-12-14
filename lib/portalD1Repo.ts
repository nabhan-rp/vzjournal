import {
  type CallForPapersItem,
  type FlagshipJournal,
  SEED_CALL_FOR_PAPERS,
  SEED_FLAGSHIP_JOURNALS,
  SEED_SCHOLARLY_PAPERS,
  type ScholarlyPaper,
} from './seedCatalog';

export interface SavedShelfPaper {
  id: string;
  ownerKey: string;
  collectionName: string;
  paperId: string;
  doi: string;
  title: string;
  authors: string;
  venue: string;
  year: number;
  url: string;
  pdfUrl: string;
  notes: string;
  savedAt: string;
}

let schemaBootstrappedInIsolate = false;

function isUsableD1(db: D1Database | undefined): db is D1Database {
  return Boolean(db && typeof db.prepare === 'function');
}

/**
 * Lazily initializes `JOURNAL_PORTAL_DB` tables and seeds flagship VZ journals & CFP entries
 * on first request per Worker isolate. Safe and idempotent.
 */
export async function ensurePortalD1Schema(db: D1Database | undefined): Promise<boolean> {
  if (!isUsableD1(db)) return false;
  if (schemaBootstrappedInIsolate) return true;

  try {
    await db.batch([
      db.prepare(`
        CREATE TABLE IF NOT EXISTS portal_journals (
          slug TEXT PRIMARY KEY,
          acronym TEXT NOT NULL,
          title_id TEXT NOT NULL,
          title_en TEXT NOT NULL,
          tagline_id TEXT NOT NULL,
          tagline_en TEXT NOT NULL,
          scope_id TEXT NOT NULL,
          scope_en TEXT NOT NULL,
          e_issn TEXT NOT NULL,
          p_issn TEXT DEFAULT '',
          frequency TEXT NOT NULL,
          discipline TEXT NOT NULL,
          editor_in_chief TEXT NOT NULL,
          avg_first_decision_days INTEGER NOT NULL DEFAULT 21,
          acceptance_rate_pct INTEGER NOT NULL DEFAULT 32,
          accent_hex TEXT NOT NULL DEFAULT '#1D4ED8',
          current_issue_label TEXT NOT NULL,
          ojs_path TEXT NOT NULL,
          indexed_in_json TEXT NOT NULL DEFAULT '[]',
          featured INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS portal_cfp (
          id TEXT PRIMARY KEY,
          journal_slug TEXT NOT NULL,
          journal_title TEXT NOT NULL,
          issue_theme_id TEXT NOT NULL,
          issue_theme_en TEXT NOT NULL,
          summary_id TEXT NOT NULL,
          summary_en TEXT NOT NULL,
          guest_editors TEXT NOT NULL,
          submission_deadline TEXT NOT NULL,
          publication_target TEXT NOT NULL,
          apc_fee_label TEXT NOT NULL DEFAULT 'IDR 0 · Diamond Open Access',
          vz_desk_template TEXT NOT NULL DEFAULT 'imrad-journal-v2',
          status TEXT NOT NULL DEFAULT 'open',
          topics_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
      db.prepare(`
        CREATE TABLE IF NOT EXISTS portal_shelf_items (
          id TEXT PRIMARY KEY,
          owner_key TEXT NOT NULL,
          collection_name TEXT NOT NULL DEFAULT 'Riset Utama',
          paper_id TEXT NOT NULL,
          doi TEXT DEFAULT '',
          title TEXT NOT NULL,
          authors TEXT NOT NULL,
          venue TEXT NOT NULL,
          year INTEGER NOT NULL,
          url TEXT NOT NULL,
          pdf_url TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          saved_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `),
    ]);

    const seedStmts = [
      // Clean up legacy jargon-heavy CFP/journal seed IDs from early deployments
      db.prepare(
        `DELETE FROM portal_cfp WHERE id IN ('cfp-2027-hybrid-serverless', 'cfp-2027-green-serverless')`,
      ),
      ...SEED_FLAGSHIP_JOURNALS.map((j) =>
        db
          .prepare(
            `INSERT INTO portal_journals
             (slug, acronym, title_id, title_en, tagline_id, tagline_en, scope_id, scope_en, e_issn, frequency, discipline, editor_in_chief, avg_first_decision_days, acceptance_rate_pct, accent_hex, current_issue_label, ojs_path, indexed_in_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(slug) DO UPDATE SET
               tagline_id = excluded.tagline_id,
               tagline_en = excluded.tagline_en,
               scope_id = excluded.scope_id,
               scope_en = excluded.scope_en
             WHERE portal_journals.tagline_id LIKE '%Serverless%'
                OR portal_journals.scope_id LIKE '%V8/WASM%'
                OR portal_journals.scope_id LIKE '%serverless%'`,
          )
          .bind(
            j.slug,
            j.acronym,
            j.title.id,
            j.title.en,
            j.tagline.id,
            j.tagline.en,
            j.scope.id,
            j.scope.en,
            j.eIssn,
            j.frequency,
            j.discipline,
            j.editorInChief,
            j.avgFirstDecisionDays,
            j.acceptanceRatePct,
            j.accentHex,
            j.currentIssueLabel,
            j.ojsUrl,
            JSON.stringify(j.indexedIn),
          ),
      ),
      ...SEED_CALL_FOR_PAPERS.map((c) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO portal_cfp
             (id, journal_slug, journal_title, issue_theme_id, issue_theme_en, summary_id, summary_en, guest_editors, submission_deadline, publication_target, apc_fee_label, vz_desk_template, status, topics_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            c.id,
            c.journalSlug,
            c.journalTitle,
            c.issueTheme.id,
            c.issueTheme.en,
            c.summary.id,
            c.summary.en,
            c.guestEditors,
            c.submissionDeadline,
            c.publicationTarget,
            c.apcFeeLabel,
            c.vzDeskTemplate,
            c.status,
            JSON.stringify(c.topics),
          ),
      ),
    ];

    await db.batch(seedStmts);
    schemaBootstrappedInIsolate = true;
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'portal_d1_bootstrap_warning',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return false;
  }
}

export async function getPortalFlagshipJournals(
  db: D1Database | undefined,
): Promise<FlagshipJournal[]> {
  const ready = await ensurePortalD1Schema(db);
  if (!ready || !isUsableD1(db)) {
    return SEED_FLAGSHIP_JOURNALS;
  }

  try {
    const { results } = await db
      .prepare('SELECT * FROM portal_journals ORDER BY featured DESC, slug ASC')
      .all<Record<string, unknown>>();
    if (!results || results.length === 0) {
      return SEED_FLAGSHIP_JOURNALS;
    }

    return results.map((row) => {
      const seedMatch = SEED_FLAGSHIP_JOURNALS.find((s) => s.slug === String(row.slug));
      let indexedIn: string[] = ['Crossref DOI', 'Google Scholar'];
      try {
        const parsed = JSON.parse(String(row.indexed_in_json || '[]'));
        if (Array.isArray(parsed)) indexedIn = parsed.map(String);
      } catch {
        // Use fallback
      }
      return {
        slug: String(row.slug),
        acronym: String(row.acronym),
        title: { id: String(row.title_id), en: String(row.title_en) },
        tagline: { id: String(row.tagline_id), en: String(row.tagline_en) },
        scope: { id: String(row.scope_id), en: String(row.scope_en) },
        eIssn: String(row.e_issn),
        pIssn: String(row.p_issn || ''),
        frequency: String(row.frequency),
        discipline: String(row.discipline),
        editorInChief: String(row.editor_in_chief),
        avgFirstDecisionDays: Number(row.avg_first_decision_days || 21),
        acceptanceRatePct: Number(row.acceptance_rate_pct || 32),
        accentHex: String(row.accent_hex || '#1D4ED8'),
        currentIssueLabel: String(row.current_issue_label),
        ojsUrl: String(row.ojs_path),
        indexedIn,
        publishedCount: seedMatch?.publishedCount ?? 12,
      };
    });
  } catch {
    return SEED_FLAGSHIP_JOURNALS;
  }
}

export async function getPortalCallForPapers(
  db: D1Database | undefined,
): Promise<CallForPapersItem[]> {
  const ready = await ensurePortalD1Schema(db);
  if (!ready || !isUsableD1(db)) {
    return SEED_CALL_FOR_PAPERS;
  }

  try {
    const { results } = await db
      .prepare("SELECT * FROM portal_cfp WHERE status != 'archived' ORDER BY submission_deadline ASC")
      .all<Record<string, unknown>>();
    if (!results || results.length === 0) {
      return SEED_CALL_FOR_PAPERS;
    }

    return results.map((row) => {
      let topics: string[] = [];
      try {
        const parsed = JSON.parse(String(row.topics_json || '[]'));
        if (Array.isArray(parsed)) topics = parsed.map(String);
      } catch {
        // Ignore parse error
      }
      return {
        id: String(row.id),
        journalSlug: String(row.journal_slug),
        journalTitle: String(row.journal_title),
        issueTheme: { id: String(row.issue_theme_id), en: String(row.issue_theme_en) },
        summary: { id: String(row.summary_id), en: String(row.summary_en) },
        guestEditors: String(row.guest_editors),
        submissionDeadline: String(row.submission_deadline),
        publicationTarget: String(row.publication_target),
        apcFeeLabel: String(row.apc_fee_label),
        vzDeskTemplate: String(row.vz_desk_template),
        status: row.status === 'closing-soon' ? 'closing-soon' : 'open',
        topics,
      };
    });
  } catch {
    return SEED_CALL_FOR_PAPERS;
  }
}

export function getSeedScholarlyPapers(): ScholarlyPaper[] {
  return SEED_SCHOLARLY_PAPERS;
}

export async function listOwnerShelfItems(
  db: D1Database | undefined,
  ownerKey: string,
): Promise<SavedShelfPaper[]> {
  const ready = await ensurePortalD1Schema(db);
  if (!ready || !isUsableD1(db) || !ownerKey) {
    return [];
  }

  try {
    const { results } = await db
      .prepare('SELECT * FROM portal_shelf_items WHERE owner_key = ? ORDER BY saved_at DESC LIMIT 100')
      .bind(ownerKey)
      .all<Record<string, unknown>>();

    return (results ?? []).map((r) => ({
      id: String(r.id),
      ownerKey: String(r.owner_key),
      collectionName: String(r.collection_name || 'Riset Utama'),
      paperId: String(r.paper_id),
      doi: String(r.doi || ''),
      title: String(r.title),
      authors: String(r.authors),
      venue: String(r.venue),
      year: Number(r.year || new Date().getFullYear()),
      url: String(r.url),
      pdfUrl: String(r.pdf_url || ''),
      notes: String(r.notes || ''),
      savedAt: String(r.saved_at),
    }));
  } catch {
    return [];
  }
}

export async function saveItemToOwnerShelf(
  db: D1Database | undefined,
  input: Omit<SavedShelfPaper, 'id' | 'savedAt'>,
): Promise<{ saved: boolean; id: string }> {
  const id = `${input.ownerKey}:${input.paperId}`;
  const ready = await ensurePortalD1Schema(db);
  if (!ready || !isUsableD1(db)) {
    return { saved: false, id };
  }

  await db
    .prepare(
      `INSERT OR REPLACE INTO portal_shelf_items
       (id, owner_key, collection_name, paper_id, doi, title, authors, venue, year, url, pdf_url, notes, saved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    )
    .bind(
      id,
      input.ownerKey,
      input.collectionName || 'Riset Utama',
      input.paperId,
      input.doi || '',
      input.title,
      input.authors,
      input.venue,
      input.year,
      input.url,
      input.pdfUrl || '',
      input.notes || '',
    )
    .run();

  return { saved: true, id };
}

export async function removeOwnerShelfItem(
  db: D1Database | undefined,
  ownerKey: string,
  paperId: string,
): Promise<boolean> {
  const ready = await ensurePortalD1Schema(db);
  if (!ready || !isUsableD1(db)) return false;

  await db
    .prepare('DELETE FROM portal_shelf_items WHERE owner_key = ? AND paper_id = ?')
    .bind(ownerKey, paperId)
    .run();
  return true;
}

const STRICT_READ_ONLY_MUTATION_REGEX =
  /\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP|PRAGMA|ATTACH|DETACH|VACUUM|REINDEX)\b/i;

function assertStrictReadOnlySelectSql(sql: string): void {
  const normalized = sql.trim();
  if (
    !/^SELECT\s+/i.test(normalized) ||
    !/\bWHERE\b/i.test(normalized) ||
    normalized.includes(';') ||
    STRICT_READ_ONLY_MUTATION_REGEX.test(normalized)
  ) {
    throw new Error('Blocked non-read-only D1 query');
  }
}

/**
 * Strictly READ-ONLY D1 shelf summary scoped to the authenticated user's candidate keys.
 * Deliberately skips `ensurePortalD1Schema()` so internal summary checks execute zero writes.
 */
export async function getReadOnlyUserShelfSummary(
  db: D1Database | undefined,
  candidateKeys: string[],
): Promise<{ shelfCount: number; lastSavedAt: string | null }> {
  if (!isUsableD1(db)) {
    return { shelfCount: 0, lastSavedAt: null };
  }

  const normalized = Array.from(
    new Set(
      candidateKeys
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length > 0),
    ),
  ).slice(0, 4);

  if (normalized.length === 0) {
    return { shelfCount: 0, lastSavedAt: null };
  }

  const k0 = normalized[0];
  const k1 = normalized[1] ?? k0;
  const k2 = normalized[2] ?? k0;
  const k3 = normalized[3] ?? k0;

  const sql =
    'SELECT COUNT(*) AS total, MAX(saved_at) AS last_saved FROM portal_shelf_items WHERE LOWER(owner_key) IN (?, ?, ?, ?)';
  assertStrictReadOnlySelectSql(sql);

  try {
    const row = await db
      .prepare(sql)
      .bind(k0, k1, k2, k3)
      .first<{ total?: number; last_saved?: string | null }>();

    let lastSavedAt: string | null = null;
    if (row?.last_saved) {
      const ms = Date.parse(String(row.last_saved));
      if (Number.isFinite(ms)) {
        lastSavedAt = new Date(ms).toISOString();
      }
    }

    return {
      shelfCount: Number(row?.total ?? 0) || 0,
      lastSavedAt,
    };
  } catch {
    return { shelfCount: 0, lastSavedAt: null };
  }
}
