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

function isPlaceholderHyperdrive(hd: Hyperdrive | undefined): boolean {
  if (!hd || !hd.host) return true;
  return hd.host === '127.0.0.1' && hd.password === 'ojs';
}

async function withHyperdriveConnection<T>(
  hd: Hyperdrive | undefined,
  fn: (conn: Awaited<ReturnType<typeof createConnection>>) => Promise<T>,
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
      connectTimeout: 4500,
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
