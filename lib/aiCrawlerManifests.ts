import { getHyperdriveBinding } from './cloudflareEnv';
import type { HostRouteResolution } from './hostRouter';
import {
  fetchLiveOjsJournals,
  searchLiveOjsArticles,
  type OjsLiveArticle,
  type OjsLiveJournal,
} from './ojsHyperdriveRepo';
import {
  getPortalCallForPapers,
  getPortalFlagshipJournals,
  getSeedScholarlyPapers,
} from './portalD1Repo';

export interface AiManifestMatch {
  isFull: boolean;
  canonicalFilename: 'llms.txt' | 'llms-full.txt';
}

const AI_MANIFEST_ROUTES: Record<string, AiManifestMatch> = {
  '/llms.txt': { isFull: false, canonicalFilename: 'llms.txt' },
  '/llms': { isFull: false, canonicalFilename: 'llms.txt' },
  '/llvm.txt': { isFull: false, canonicalFilename: 'llms.txt' },
  '/llvm': { isFull: false, canonicalFilename: 'llms.txt' },
  '/llms-full.txt': { isFull: true, canonicalFilename: 'llms-full.txt' },
  '/llms-full': { isFull: true, canonicalFilename: 'llms-full.txt' },
  '/llvm-full.txt': { isFull: true, canonicalFilename: 'llms-full.txt' },
  '/llvm-full': { isFull: true, canonicalFilename: 'llms-full.txt' },
};

export function matchAiManifestPath(pathname: string): AiManifestMatch | null {
  const cleaned = (pathname.replace(/\/+$/, '') || '/').toLowerCase();
  return AI_MANIFEST_ROUTES[cleaned] ?? null;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeIsoDate(raw: string | undefined): string {
  if (!raw) return new Date().toISOString();
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
}

export async function buildAiManifestText(
  env: Partial<Env>,
  route: HostRouteResolution,
  isFull: boolean,
): Promise<string> {
  const portalUrl = `https://${route.portalHost}`;
  const jurnalAliasUrl = `https://${route.jurnalAliasHost}`;
  const ojsUrl = `https://${route.ojsHost}`;
  const isOjsHost = route.role === 'ojs' || route.role === 'ojs-alias';
  const hd = getHyperdriveBinding(env as Env, 'HYPERDRIVE');

  const [portalJournals, cfpItems, liveJournalsRes, liveArticlesRes] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB).catch(() => []),
    getPortalCallForPapers(env.JOURNAL_PORTAL_DB).catch(() => []),
    fetchLiveOjsJournals(hd, ojsUrl).catch(() => ({
      connected: false,
      journals: [] as OjsLiveJournal[],
    })),
    searchLiveOjsArticles(hd, '', isFull ? 25 : 10, ojsUrl).catch(() => ({
      connected: false,
      articles: [] as OjsLiveArticle[],
    })),
  ]);

  const liveArticles = liveArticlesRes.articles;

  const seedPapers = getSeedScholarlyPapers();

  const headerLines = isOjsHost
    ? [
        `# VZ Journal — Peer-Reviewed Editorial & OJS 3.6 Publishing Engine (${route.ojsHost})`,
        '',
        `> Official Open Journal Systems (OJS 3.6) scholarly publishing, peer-review workflow, Google Scholar citation indexing, and OAI-PMH 2.0 harvester endpoint for the vz.gay academic ecosystem, operated by PT Galeri Langkah Bahagia Yuwana (galbay).`,
      ]
    : [
        `# VZ Journal — Open-Access Academic Discovery Portal & Research Studio (${route.portalHost})`,
        '',
        `> Integrated scholarly discovery hub, Open DOI federated search (Crossref & OpenAlex), AI Literature Matrix Studio, interactive citation graph, IMRaD manuscript readiness checker, and 3D issue reader linked to OJS 3.6 peer-review publishing (${ojsUrl}), operated by PT Galeri Langkah Bahagia Yuwana (galbay).`,
      ];

  const liveJournals = liveJournalsRes.journals;
  const journalMap = new Map<string, string>();

  for (const j of portalJournals) {
    const targetUrl = `${ojsUrl}/${encodeURIComponent(j.slug)}`;
    journalMap.set(
      j.slug.toLowerCase(),
      isFull
        ? `### ${j.title.en} (${j.acronym})\n- Title (ID): ${j.title.id}\n- e-ISSN: ${j.eIssn}\n- Frequency: ${j.frequency}\n- Discipline: ${j.discipline}\n- OJS Editorial URL: ${targetUrl}\n- Scope: ${j.scope.en}`
        : `- **${j.title.en}** (${j.acronym}, e-ISSN ${j.eIssn}): ${targetUrl} — ${j.tagline.en}`,
    );
  }

  for (const live of liveJournals) {
    const key = live.slug.toLowerCase();
    if (journalMap.has(key) && !isFull) continue;
    const issnLabel = live.onlineIssn || live.printIssn || 'Diamond Open Access';
    journalMap.set(
      key,
      isFull
        ? `### ${live.name} (${live.acronym})\n- ISSN: ${issnLabel}\n- Published Articles: ${live.publishedArticlesCount}\n- OJS URL: ${live.ojsUrl}\n- Description: ${live.description || 'Peer-reviewed open-access journal in the vz.gay academic ecosystem.'}`
        : `- **${live.name}** (${live.acronym}, ${issnLabel}, ${live.publishedArticlesCount} published): ${live.ojsUrl}`,
    );
  }

  const lines: string[] = [
    ...headerLines,
    '',
    '## Hosts & Scholarly Ecosystem',
    `- **Canonical Discovery Portal**: ${portalUrl} (Indonesian official alias: ${jurnalAliasUrl})`,
    `- **Editorial & Peer-Review Engine (OJS 3.6)**: ${ojsUrl}`,
    `- **Akun VZ Single Sign-On**: ${ojsUrl}/auth/login & ${portalUrl}/auth/login (unified via https://accounts.vz.gay & https://myaccount.vz.gay)`,
    `- **Connected VZ Services**: https://library.vz.gay, https://science.vz.gay, https://desk.vz.gay, https://forum.vz.gay, https://search.vz.gay, https://vz.gay`,
    '',
    '## Core Scholarly Capabilities',
    `- [Journals Directory](${portalUrl}/journals): Verified flagship Diamond Open Access journals and live OJS issues.`,
    `- [Open DOI Federated Search](${portalUrl}/search): Unified lookup across Crossref DOI, OpenAlex works, and VZ OJS articles with one-click APA/IEEE/MLA/Chicago/BibTeX/RIS export.`,
    `- [Literature Matrix Studio](${portalUrl}/matrix): Side-by-side methodology, key findings, and research gap synthesis across up to 6 scholarly papers.`,
    `- [Manuscript Readiness Pre-Check](${portalUrl}/precheck): Automated IMRaD abstract quality & Crossref DOI hygiene verification prior to OJS submission.`,
    `- [Call for Papers Board](${portalUrl}/cfp): Active special issues, submission deadlines, and APC-free publishing schedules.`,
    `- [OJS Editorial Portal](${ojsUrl}): Full peer-review submission, editorial assignment, galley publication, and Google Scholar metadata.`,
    '',
    '## Journals Catalog',
    ...(journalMap.size > 0
      ? Array.from(journalMap.values())
      : ['- **VZ Journal Editorial Home**: ' + ojsUrl]),
    '',
    '## Active Call for Papers (Diamond Open Access · Zero APC)',
    ...(cfpItems.length > 0
      ? cfpItems.map((c) =>
          isFull
            ? `### ${c.issueTheme.en}\n- Journal: ${c.journalTitle}\n- Deadline: ${c.submissionDeadline}\n- Fee Policy: ${c.apcFeeLabel}\n- Topics: ${c.topics.join(', ')}`
            : `- **${c.issueTheme.en}** (${c.journalTitle}, Deadline: ${c.submissionDeadline}, ${c.apcFeeLabel})`,
        )
      : [`- Open continuous submissions via ${ojsUrl}`]),
  ];

  if (liveArticles.length > 0) {
    lines.push(
      '',
      '## Published OJS Articles',
      ...liveArticles.map((art) => {
        const doiText = art.doi ? ` | DOI: https://doi.org/${art.doi}` : '';
        if (!isFull) {
          return `- **${art.title}** (${art.journalTitle}, ${art.year}${doiText}): ${art.ojsArticleUrl}`;
        }
        return [
          `### ${art.title}`,
          `- Authors: ${art.authors.join(', ') || 'VZ Scholarly Contributor'}`,
          `- Journal: ${art.journalTitle} (${art.year})`,
          `- Article URL: ${art.ojsArticleUrl}`,
          art.pdfGalleyUrl ? `- PDF Galley: ${art.pdfGalleyUrl}` : null,
          art.doi ? `- DOI: https://doi.org/${art.doi}` : null,
          art.abstractText ? `- Abstract: ${art.abstractText.slice(0, 600)}` : null,
        ]
          .filter(Boolean)
          .join('\n');
      }),
    );
  }

  if (isFull && seedPapers.length > 0) {
    lines.push(
      '',
      '## Featured Open-Access Research Papers & Reproducible Datasets',
      ...seedPapers.map(
        (p) =>
          `### ${p.title}\n- DOI: https://doi.org/${p.doi}\n- Authors: ${p.authors.join(', ')}\n- Venue: ${p.journalTitle} (${p.volumeIssue})\n- License: ${p.licenseLabel}\n- Abstract: ${p.abstract.en}`,
      ),
    );
  }

  const baseHostUrl = isOjsHost ? ojsUrl : portalUrl;
  lines.push(
    '',
    '## Machine-Readable & AI Crawler Endpoints',
    `- Summary Manifests (both hosts): ${baseHostUrl}/llms.txt | ${baseHostUrl}/llms | ${baseHostUrl}/llvm.txt | ${baseHostUrl}/llvm`,
    `- Full Reference Manifests (both hosts): ${baseHostUrl}/llms-full.txt | ${baseHostUrl}/llms-full | ${baseHostUrl}/llvm-full.txt | ${baseHostUrl}/llvm-full`,
    `- Companion Host Manifests: ${isOjsHost ? portalUrl : ojsUrl}/llms.txt | ${isOjsHost ? portalUrl : ojsUrl}/llms-full.txt`,
    `- Sitemaps: ${portalUrl}/sitemap.xml & ${ojsUrl}/sitemap.xml`,
    `- Robots Policies: ${portalUrl}/robots.txt & ${ojsUrl}/robots.txt`,
    `- RSS 2.0 Scholarly Feed: ${portalUrl}/feed.xml`,
    `- OpenSearch Discovery: ${portalUrl}/opensearch.xml`,
    `- OAI-PMH 2.0 Metadata Harvester: ${ojsUrl}/index/oai`,
  );

  return lines.join('\n');
}

export async function serveEdgeAiManifest(
  request: Request,
  env: Partial<Env>,
  route: HostRouteResolution,
  match: AiManifestMatch,
): Promise<Response> {
  const canonicalUrl = `https://${route.canonicalHost}/${match.canonicalFilename}`;
  const headers: Record<string, string> = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'index, follow',
    Link: `<${canonicalUrl}>; rel="canonical"`,
  };

  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }

  const body = await buildAiManifestText(env, route, match.isFull);
  return new Response(body, { status: 200, headers });
}

export function buildRobotsTxt(route: HostRouteResolution): string {
  const hostOrigin = `https://${route.canonicalHost}`;
  const isOjsHost = route.role === 'ojs' || route.role === 'ojs-alias';

  const disallowPaths = isOjsHost
    ? [
        '/docs',
        '/docs/',
        '/api/',
        '/auth/',
        '/_cf_internal/',
        '/__ojs/',
        '/__ojs_install_status',
        '/cache/',
        '/serverless/',
        '/dbscripts/',
        '/tools/',
        '/index/*/login',
        '/index/*/user/register',
        '/index/*/vzauth/',
      ]
    : ['/docs', '/docs/', '/api/', '/auth/', '/shelf', '/_cf_internal/', '/__ojs/'];

  const crawlerAgents = [
    'Googlebot',
    'Googlebot-Scholar',
    'Bingbot',
    'Google-Extended',
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'anthropic-ai',
    'PerplexityBot',
    'Applebot-Extended',
    'CCBot',
    '*',
  ];

  const blocks = crawlerAgents.map((agent) =>
    [
      `User-agent: ${agent}`,
      'Allow: /',
      ...disallowPaths.map((p) => `Disallow: ${p}`),
      '',
    ].join('\n'),
  );

  return [
    ...blocks,
    `Sitemap: ${hostOrigin}/sitemap.xml`,
    '',
    '# AI / LLM Discovery Manifests',
    `# LLMs Summary: ${hostOrigin}/llms.txt (aliases: /llms, /llvm.txt, /llvm)`,
    `# LLMs Full: ${hostOrigin}/llms-full.txt (aliases: /llms-full, /llvm-full.txt, /llvm-full)`,
  ].join('\n');
}

export function serveEdgeRobotsTxt(request: Request, route: HostRouteResolution): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }
  return new Response(buildRobotsTxt(route), { status: 200, headers });
}

export async function buildSitemapXml(
  env: Partial<Env>,
  route: HostRouteResolution,
): Promise<string> {
  const isOjsHost = route.role === 'ojs' || route.role === 'ojs-alias';
  const hd = getHyperdriveBinding(env as Env, 'HYPERDRIVE');
  const nowIso = new Date().toISOString();

  interface SitemapEntry {
    loc: string;
    lastmod: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
  }

  const entries: SitemapEntry[] = [];

  if (isOjsHost) {
    const ojsOrigin = `https://${route.ojsHost}`;
    entries.push(
      { loc: `${ojsOrigin}/`, lastmod: nowIso, changefreq: 'daily', priority: '1.0' },
      { loc: `${ojsOrigin}/index/oai`, lastmod: nowIso, changefreq: 'daily', priority: '0.7' },
      { loc: `${ojsOrigin}/llms.txt`, lastmod: nowIso, changefreq: 'weekly', priority: '0.6' },
      { loc: `${ojsOrigin}/llms-full.txt`, lastmod: nowIso, changefreq: 'weekly', priority: '0.6' },
    );

    const [journalsRes, articlesRes] = await Promise.all([
      fetchLiveOjsJournals(hd, ojsOrigin).catch(() => ({
        connected: false,
        journals: [] as OjsLiveJournal[],
      })),
      searchLiveOjsArticles(hd, '', 50, ojsOrigin).catch(() => ({
        connected: false,
        articles: [] as OjsLiveArticle[],
      })),
    ]);
    const articles = articlesRes.articles;

    for (const j of journalsRes.journals) {
      entries.push({
        loc: j.ojsUrl,
        lastmod: nowIso,
        changefreq: 'weekly',
        priority: '0.9',
      });
      entries.push({
        loc: `${j.ojsUrl}/issue/current`,
        lastmod: nowIso,
        changefreq: 'weekly',
        priority: '0.85',
      });
      entries.push({
        loc: `${j.ojsUrl}/issue/archive`,
        lastmod: nowIso,
        changefreq: 'weekly',
        priority: '0.8',
      });
    }

    for (const a of articles) {
      entries.push({
        loc: a.ojsArticleUrl,
        lastmod: safeIsoDate(a.datePublished),
        changefreq: 'monthly',
        priority: '0.85',
      });
    }
  } else {
    const portalOrigin = `https://${route.portalHost}`;
    entries.push(
      { loc: `${portalOrigin}/`, lastmod: nowIso, changefreq: 'daily', priority: '1.0' },
      { loc: `${portalOrigin}/journals`, lastmod: nowIso, changefreq: 'weekly', priority: '0.9' },
      { loc: `${portalOrigin}/search`, lastmod: nowIso, changefreq: 'daily', priority: '0.9' },
      { loc: `${portalOrigin}/matrix`, lastmod: nowIso, changefreq: 'weekly', priority: '0.85' },
      { loc: `${portalOrigin}/precheck`, lastmod: nowIso, changefreq: 'monthly', priority: '0.8' },
      { loc: `${portalOrigin}/cfp`, lastmod: nowIso, changefreq: 'weekly', priority: '0.9' },
      { loc: `${portalOrigin}/feed.xml`, lastmod: nowIso, changefreq: 'daily', priority: '0.7' },
      { loc: `${portalOrigin}/llms.txt`, lastmod: nowIso, changefreq: 'weekly', priority: '0.6' },
      { loc: `${portalOrigin}/llms-full.txt`, lastmod: nowIso, changefreq: 'weekly', priority: '0.6' },
    );

    const journals = await getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB).catch(() => []);
    for (const j of journals) {
      entries.push({
        loc: `${portalOrigin}/search?q=${encodeURIComponent(j.acronym)}`,
        lastmod: nowIso,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }
  }

  const seen = new Set<string>();
  const urlTags = entries
    .filter((e) => {
      if (seen.has(e.loc)) return false;
      seen.add(e.loc);
      return true;
    })
    .map(
      (e) =>
        `  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlTags}\n</urlset>`;
}

export async function serveEdgeSitemapXml(
  request: Request,
  env: Partial<Env>,
  route: HostRouteResolution,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=1800, s-maxage=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }
  const xml = await buildSitemapXml(env, route);
  return new Response(xml, { status: 200, headers });
}
