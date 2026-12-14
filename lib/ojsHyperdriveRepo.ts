import { createConnection, type RowDataPacket } from 'mysql2/promise';

export interface OjsLiveJournal {
  journalId: number;
  slug: string;
  name: string;
  acronym: string;
  description: string;
  onlineIssn: string;
  printIssn: string;
  publishedArticlesCount: number;
  ojsUrl: string;
}

export interface OjsLiveArticle {
  submissionId: number;
  publicationId: number;
  journalSlug: string;
  journalTitle: string;
  title: string;
  subtitle: string;
  abstractText: string;
  authors: string[];
  year: number;
  datePublished: string;
  doi: string;
  ojsArticleUrl: string;
  pdfGalleyUrl: string;
  keywords: string[];
}

export interface OjsScholarReadOnlyMatch {
  connected: boolean;
  matchedUser: boolean;
  ojsUsername: string | null;
  orcid: string | null;
  roles: Array<'author' | 'reviewer'>;
  authoredSubmissionsCount: number;
  activeReviewsCount: number;
  completedReviewsCount: number;
  lastActivityAt: string | null;
}

const MUTATION_SQL_REGEX = /\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP|TRUNCATE|GRANT|REVOKE|LOCK|CALL)\b/i;

function assertReadOnlySelect(sql: string): void {
  const normalized = sql.trim();
  if (!/^SELECT\s+/i.test(normalized) || normalized.includes(';') || MUTATION_SQL_REGEX.test(normalized)) {
    throw new Error('Blocked non-read-only SQL query against OJS Hyperdrive');
  }
}

function isPlaceholderHyperdrive(hd: Hyperdrive | undefined): boolean {
  if (!hd || !hd.host) return true;
  return hd.host === '127.0.0.1' && hd.password === 'ojs';
}

async function withHyperdriveConnection<T>(
  hd: Hyperdrive | undefined,
  fn: (conn: Awaited<ReturnType<typeof createConnection>>) => Promise<T>,
  connectTimeoutMs = 4500,
): Promise<T | null> {
  if (!hd || isPlaceholderHyperdrive(hd)) {
    return null;
  }

  let conn: Awaited<ReturnType<typeof createConnection>> | null = null;
  try {
    conn = await createConnection({
      host: hd.host,
      port: hd.port,
      user: hd.user,
      password: hd.password,
      database: hd.database,
      connectTimeout: connectTimeoutMs,
      // Required by Cloudflare Workers runtime (eval() is disallowed in workerd)
      disableEval: true,
    });
    return await fn(conn);
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'hyperdrive_mysql_query_failed',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  } finally {
    if (conn) {
      try {
        await conn.end();
      } catch {
        // Ignore close error
      }
    }
  }
}

export async function countPendingOjsJobs(freshHyperdrive: Hyperdrive | undefined): Promise<number> {
  const count = await withHyperdriveConnection(freshHyperdrive, async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS pending_count FROM jobs WHERE available_at <= UNIX_TIMESTAMP()',
    );
    const raw = rows[0]?.pending_count;
    return typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? '0'), 10) || 0;
  });
  return count ?? 0;
}

export async function fetchLiveOjsJournals(
  cachedHyperdrive: Hyperdrive | undefined,
  ojsBaseUrl = 'https://ojs.journal.vz.gay',
): Promise<{ connected: boolean; journals: OjsLiveJournal[] }> {
  const rows = await withHyperdriveConnection(cachedHyperdrive, async (conn) => {
    const [journalRows] = await conn.query<RowDataPacket[]>(`
      SELECT
        j.journal_id,
        j.path AS slug,
        MAX(CASE WHEN js.setting_name = 'name' THEN js.setting_value END) AS name,
        MAX(CASE WHEN js.setting_name = 'acronym' THEN js.setting_value END) AS acronym,
        MAX(CASE WHEN js.setting_name = 'description' THEN js.setting_value END) AS description,
        MAX(CASE WHEN js.setting_name = 'onlineIssn' THEN js.setting_value END) AS online_issn,
        MAX(CASE WHEN js.setting_name = 'printIssn' THEN js.setting_value END) AS print_issn,
        (
          SELECT COUNT(*)
          FROM submissions s
          WHERE s.context_id = j.journal_id AND s.status = 3
        ) AS published_count
      FROM journals j
      LEFT JOIN journal_settings js ON js.journal_id = j.journal_id
      WHERE j.enabled = 1
      GROUP BY j.journal_id, j.path
      ORDER BY j.seq ASC
      LIMIT 24
    `);
    return journalRows;
  });

  if (!rows) {
    return { connected: false, journals: [] };
  }

  const base = ojsBaseUrl.replace(/\/$/, '');
  const journals: OjsLiveJournal[] = rows.map((r) => ({
    journalId: Number(r.journal_id),
    slug: String(r.slug || 'index'),
    name: String(r.name || r.slug || 'VZ Journal'),
    acronym: String(r.acronym || String(r.slug || 'VZJ').toUpperCase()),
    description: String(r.description || '').replace(/<[^>]+>/g, '').trim(),
    onlineIssn: String(r.online_issn || ''),
    printIssn: String(r.print_issn || ''),
    publishedArticlesCount: Number(r.published_count || 0),
    ojsUrl: `${base}/${encodeURIComponent(String(r.slug || 'index'))}`,
  }));

  return { connected: true, journals };
}

export async function searchLiveOjsArticles(
  cachedHyperdrive: Hyperdrive | undefined,
  query = '',
  limit = 20,
  ojsBaseUrl = 'https://ojs.journal.vz.gay',
): Promise<{ connected: boolean; articles: OjsLiveArticle[] }> {
  const safeLimit = Math.min(50, Math.max(1, limit));
  const trimmedQuery = query.trim();

  const rows = await withHyperdriveConnection(cachedHyperdrive, async (conn) => {
    const sql = `
      SELECT
        s.submission_id,
        p.publication_id,
        p.date_published,
        j.path AS journal_slug,
        COALESCE(
          (SELECT js.setting_value FROM journal_settings js WHERE js.journal_id = j.journal_id AND js.setting_name = 'name' LIMIT 1),
          j.path
        ) AS journal_title,
        COALESCE(
          (SELECT ps.setting_value FROM publication_settings ps WHERE ps.publication_id = p.publication_id AND ps.setting_name = 'title' LIMIT 1),
          'Untitled Article'
        ) AS title,
        COALESCE(
          (SELECT ps2.setting_value FROM publication_settings ps2 WHERE ps2.publication_id = p.publication_id AND ps2.setting_name = 'subtitle' LIMIT 1),
          ''
        ) AS subtitle,
        COALESCE(
          (SELECT ps3.setting_value FROM publication_settings ps3 WHERE ps3.publication_id = p.publication_id AND ps3.setting_name = 'abstract' LIMIT 1),
          ''
        ) AS abstract_html,
        COALESCE(d.doi, '') AS doi,
        (
          SELECT pg.galley_id
          FROM publication_galleys pg
          WHERE pg.publication_id = p.publication_id
          ORDER BY pg.seq ASC
          LIMIT 1
        ) AS first_galley_id
      FROM submissions s
      INNER JOIN publications p ON p.publication_id = s.current_publication_id
      INNER JOIN journals j ON j.journal_id = s.context_id
      LEFT JOIN dois d ON d.doi_id = p.doi_id
      WHERE s.status = 3
        AND (
          ? = ''
          OR EXISTS (
            SELECT 1 FROM publication_settings psq
            WHERE psq.publication_id = p.publication_id
              AND psq.setting_name IN ('title', 'abstract')
              AND psq.setting_value LIKE CONCAT('%', ?, '%')
          )
          OR (d.doi IS NOT NULL AND d.doi LIKE CONCAT('%', ?, '%'))
        )
      ORDER BY p.date_published DESC, s.submission_id DESC
      LIMIT ?
    `;

    const [articleRows] = await conn.query<RowDataPacket[]>(sql, [
      trimmedQuery,
      trimmedQuery,
      trimmedQuery,
      safeLimit,
    ]);
    return articleRows;
  });

  if (!rows) {
    return { connected: false, articles: [] };
  }

  const base = ojsBaseUrl.replace(/\/$/, '');
  const articles: OjsLiveArticle[] = rows.map((r) => {
    const submissionId = Number(r.submission_id);
    const journalSlug = String(r.journal_slug || 'journal');
    const datePublished = r.date_published
      ? new Date(String(r.date_published)).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    const year = Number.parseInt(datePublished.slice(0, 4), 10) || new Date().getFullYear();
    const galleyId = r.first_galley_id ? Number(r.first_galley_id) : null;
    const articleUrl = `${base}/${encodeURIComponent(journalSlug)}/article/view/${submissionId}`;

    return {
      submissionId,
      publicationId: Number(r.publication_id),
      journalSlug,
      journalTitle: String(r.journal_title || journalSlug),
      title: String(r.title || 'Untitled Article').replace(/<[^>]+>/g, '').trim(),
      subtitle: String(r.subtitle || '').replace(/<[^>]+>/g, '').trim(),
      abstractText: String(r.abstract_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      authors: ['VZ Editorial Contributor'],
      year,
      datePublished,
      doi: String(r.doi || ''),
      ojsArticleUrl: articleUrl,
      pdfGalleyUrl: galleyId ? `${articleUrl}/${galleyId}` : '',
      keywords: [],
    };
  });

  return { connected: true, articles };
}

function normalizeOrcidId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return match ? match[1].toUpperCase() : null;
}

function maxIsoDate(values: Array<unknown>): string | null {
  let bestMs = 0;
  let bestIso: string | null = null;
  for (const val of values) {
    if (!val) continue;
    const ms = Date.parse(String(val));
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = new Date(ms).toISOString();
    }
  }
  return bestIso;
}

/**
 * Strictly READ-ONLY scholar lookup against OJS MySQL via Hyperdrive.
 * Matches email addresses / @vz.gay aliases / ORCID iD to OJS author & reviewer records.
 */
export async function lookupOjsScholarReadOnly(
  cachedHyperdrive: Hyperdrive | undefined,
  opts: { emails: string[]; orcid?: string | null },
): Promise<OjsScholarReadOnlyMatch> {
  const emptyResult: OjsScholarReadOnlyMatch = {
    connected: false,
    matchedUser: false,
    ojsUsername: null,
    orcid: normalizeOrcidId(opts.orcid),
    roles: [],
    authoredSubmissionsCount: 0,
    activeReviewsCount: 0,
    completedReviewsCount: 0,
    lastActivityAt: null,
  };

  const uniqueEmails = Array.from(
    new Set(
      opts.emails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@')),
    ),
  ).slice(0, 4);

  const orcid = normalizeOrcidId(opts.orcid);
  if (uniqueEmails.length === 0 && !orcid) {
    return emptyResult;
  }

  const email0 = uniqueEmails[0] ?? '__none__';
  const email1 = uniqueEmails[1] ?? email0;
  const email2 = uniqueEmails[2] ?? email0;
  const email3 = uniqueEmails[3] ?? email0;

  const result = await withHyperdriveConnection(
    cachedHyperdrive,
    async (conn) => {
      const userSql = orcid
        ? `SELECT u.user_id, u.username,
             (SELECT us.setting_value FROM user_settings us WHERE us.user_id = u.user_id AND us.setting_name = 'orcid' LIMIT 1) AS orcid_val
           FROM users u
           LEFT JOIN user_settings us_match ON us_match.user_id = u.user_id AND us_match.setting_name = 'orcid'
           WHERE u.disabled = 0
             AND (LOWER(u.email) IN (?, ?, ?, ?) OR us_match.setting_value LIKE CONCAT('%', ?))
           LIMIT 1`
        : `SELECT u.user_id, u.username,
             (SELECT us.setting_value FROM user_settings us WHERE us.user_id = u.user_id AND us.setting_name = 'orcid' LIMIT 1) AS orcid_val
           FROM users u
           WHERE u.disabled = 0 AND LOWER(u.email) IN (?, ?, ?, ?)
           LIMIT 1`;
      assertReadOnlySelect(userSql);

      const userParams = orcid
        ? [email0, email1, email2, email3, orcid]
        : [email0, email1, email2, email3];
      const [userRows] = await conn.query<RowDataPacket[]>(userSql, userParams);
      const userRow = userRows[0];

      const authorSql = orcid
        ? `SELECT COUNT(DISTINCT p.submission_id) AS authored_count, MAX(s.last_modified) AS last_sub_mod
           FROM authors a
           INNER JOIN publications p ON p.publication_id = a.publication_id
           INNER JOIN submissions s ON s.submission_id = p.submission_id
           LEFT JOIN author_settings ast ON ast.author_id = a.author_id AND ast.setting_name = 'orcid'
           WHERE LOWER(a.email) IN (?, ?, ?, ?) OR ast.setting_value LIKE CONCAT('%', ?)`
        : `SELECT COUNT(DISTINCT p.submission_id) AS authored_count, MAX(s.last_modified) AS last_sub_mod
           FROM authors a
           INNER JOIN publications p ON p.publication_id = a.publication_id
           INNER JOIN submissions s ON s.submission_id = p.submission_id
           WHERE LOWER(a.email) IN (?, ?, ?, ?)`;
      assertReadOnlySelect(authorSql);

      const authorParams = orcid
        ? [email0, email1, email2, email3, orcid]
        : [email0, email1, email2, email3];
      const [authorRows] = await conn.query<RowDataPacket[]>(authorSql, authorParams);
      const authoredSubmissionsCount = Number(authorRows[0]?.authored_count ?? 0);
      const lastSubMod = authorRows[0]?.last_sub_mod ?? null;

      let activeReviewsCount = 0;
      let completedReviewsCount = 0;
      let lastRevMod: unknown = null;

      if (userRow?.user_id) {
        const revSql = `SELECT
             SUM(CASE WHEN date_completed IS NULL AND declined = 0 AND cancelled = 0 THEN 1 ELSE 0 END) AS active_reviews,
             SUM(CASE WHEN date_completed IS NOT NULL THEN 1 ELSE 0 END) AS completed_reviews,
             MAX(last_modified) AS last_rev_mod
           FROM review_assignments
           WHERE reviewer_id = ?`;
        assertReadOnlySelect(revSql);
        const [revRows] = await conn.query<RowDataPacket[]>(revSql, [Number(userRow.user_id)]);
        activeReviewsCount = Number(revRows[0]?.active_reviews ?? 0);
        completedReviewsCount = Number(revRows[0]?.completed_reviews ?? 0);
        lastRevMod = revRows[0]?.last_rev_mod ?? null;
      }

      const roles: Array<'author' | 'reviewer'> = [];
      if (authoredSubmissionsCount > 0) roles.push('author');
      if (activeReviewsCount + completedReviewsCount > 0) roles.push('reviewer');

      const matchedOrcid = normalizeOrcidId(
        userRow?.orcid_val ? String(userRow.orcid_val) : orcid,
      );

      return {
        connected: true,
        matchedUser: Boolean(userRow?.user_id || authoredSubmissionsCount > 0),
        ojsUsername: userRow?.username ? String(userRow.username) : null,
        orcid: matchedOrcid,
        roles,
        authoredSubmissionsCount,
        activeReviewsCount,
        completedReviewsCount,
        lastActivityAt: maxIsoDate([lastSubMod, lastRevMod]),
      } satisfies OjsScholarReadOnlyMatch;
    },
    2500,
  );

  return result ?? emptyResult;
}

export interface OjsInstallProgress {
  connected: boolean;
  tableCount: number;
  completed: boolean;
  adminReady: boolean;
}

/**
 * Strictly READ-ONLY install progress checker used while `OJS_INSTALLED=Off`
 * so the browser can poll progress without risking an edge 524/disconnect error.
 */
export async function checkOjsInstallProgress(
  freshHyperdrive: Hyperdrive | undefined,
): Promise<OjsInstallProgress> {
  const result = await withHyperdriveConnection(
    freshHyperdrive,
    async (conn) => {
      const tableCountSql =
        'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE()';
      assertReadOnlySelect(tableCountSql);
      const [tblRows] = await conn.query<RowDataPacket[]>(tableCountSql);
      const tableCount = Number(tblRows[0]?.table_count ?? 0);

      let done = 0;
      let usersCount = 0;
      if (tableCount > 0) {
        try {
          const versionsSql =
            "SELECT COUNT(*) AS done FROM versions WHERE product = 'ojs2' AND current = 1";
          assertReadOnlySelect(versionsSql);
          const [vRows] = await conn.query<RowDataPacket[]>(versionsSql);
          done = Number(vRows[0]?.done ?? 0);
        } catch {
          done = 0;
        }
        try {
          const usersSql = 'SELECT COUNT(*) AS users_count FROM users';
          assertReadOnlySelect(usersSql);
          const [uRows] = await conn.query<RowDataPacket[]>(usersSql);
          usersCount = Number(uRows[0]?.users_count ?? 0);
        } catch {
          usersCount = 0;
        }
      }

      return {
        connected: true,
        tableCount,
        completed: done > 0 && usersCount > 0,
        adminReady: usersCount > 0,
      } satisfies OjsInstallProgress;
    },
    3000,
  );

  return (
    result ?? {
      connected: false,
      tableCount: 0,
      completed: false,
      adminReady: false,
    }
  );
}
