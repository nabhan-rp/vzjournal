import { searchLiveOjsArticles } from './ojsHyperdriveRepo';
import { SEED_SCHOLARLY_PAPERS, type ScholarlyPaper } from './seedCatalog';

export interface FederatedSearchOptions {
  query: string;
  page?: number;
  onlyOpenAccess?: boolean;
  yearFrom?: number;
  sourceFilter?: 'all' | 'vz-ojs' | 'global-doi';
  hyperdrive?: Hyperdrive;
  kv?: KVNamespace;
  ojsBaseUrl?: string;
}

export interface FederatedSearchResult {
  query: string;
  detectedDoi: string | null;
  page: number;
  totalReturned: number;
  ojsMysqlConnected: boolean;
  providersUsed: string[];
  results: ScholarlyPaper[];
}

const USER_AGENT = 'VZJournal-AcademicDiscovery/1.0 (https://journal.vz.gay; mailto:journal@vz.gay)';

export function extractNormalizedDoi(input: string): string | null {
  const trimmed = input.trim();
  const match = trimmed.match(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  return match ? match[1] : null;
}

function cleanXmlAndHtml(raw: string): string {
  return raw
    .replace(/<jats:title[^>]*>.*?<\/jats:title>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function resolveDirectCrossrefDoi(doi: string): Promise<ScholarlyPaper | null> {
  // Check local VZ papers first
  const localMatch = SEED_SCHOLARLY_PAPERS.find(
    (p) => p.doi.toLowerCase() === doi.toLowerCase(),
  );
  if (localMatch) {
    return localMatch;
  }

  try {
    const res = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=journal@vz.gay`,
      {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(5500),
      },
    );
    if (!res.ok) return null;
    const payload = (await res.json()) as { message?: Record<string, unknown> };
    if (!payload.message) return null;
    return mapCrossrefItemToPaper(payload.message, 0);
  } catch {
    return null;
  }
}

function mapCrossrefItemToPaper(item: Record<string, unknown>, idx: number): ScholarlyPaper {
  const rawTitle = Array.isArray(item.title) ? String(item.title[0] ?? '') : String(item.title ?? '');
  const rawSubtitle = Array.isArray(item.subtitle) ? String(item.subtitle[0] ?? '') : '';
  const doi = String(item.DOI ?? '');
  const containerTitle = Array.isArray(item['container-title'])
    ? String(item['container-title'][0] ?? '')
    : '';
  const venue = containerTitle || String(item.publisher ?? 'Peer-Reviewed Journal');

  const rawAuthors = Array.isArray(item.author) ? (item.author as Array<Record<string, unknown>>) : [];
  const authors = rawAuthors
    .slice(0, 6)
    .map((a) => [a.given, a.family].filter(Boolean).join(' ') || String(a.name ?? ''))
    .filter(Boolean);

  const issuedParts = (item.issued as { 'date-parts'?: number[][] } | undefined)?.['date-parts'];
  const year = issuedParts?.[0]?.[0] ?? new Date().getFullYear();
  const month = String(issuedParts?.[0]?.[1] ?? 1).padStart(2, '0');
  const day = String(issuedParts?.[0]?.[2] ?? 1).padStart(2, '0');

  const links = Array.isArray(item.link) ? (item.link as Array<Record<string, unknown>>) : [];
  const pdfLink =
    links.find((l) => String(l['content-type'] ?? '').toLowerCase().includes('pdf'))?.URL ?? '';

  const abstractRaw = cleanXmlAndHtml(String(item.abstract ?? ''));
  const fallbackAbstract = `Artikel ilmiah terindeks Open DOI pada ${venue} (${year})${doi ? ` dengan pengenal permanen https://doi.org/${doi}` : ''}.`;

  const subjects = Array.isArray(item.subject) ? item.subject.map(String).slice(0, 5) : [];
  const url = String(item.URL ?? (doi ? `https://doi.org/${doi}` : 'https://journal.vz.gay'));
  const citedBy =
    typeof item['is-referenced-by-count'] === 'number' ? item['is-referenced-by-count'] : 0;

  return {
    id: doi ? `crossref-${doi}` : `crossref-${year}-${idx}`,
    doi,
    journalSlug: 'open-doi',
    journalTitle: venue,
    source: 'crossref',
    title: cleanXmlAndHtml(rawTitle) || 'Untitled Scholarly Work',
    subtitle: cleanXmlAndHtml(rawSubtitle) || undefined,
    authors: authors.length > 0 ? authors : ['Scholarly Author'],
    affiliations: [],
    year,
    publishedAt: `${year}-${month}-${day}`,
    volumeIssue: [
      item.volume ? `Vol. ${String(item.volume)}` : '',
      item.issue ? `No. ${String(item.issue)}` : '',
    ]
      .filter(Boolean)
      .join(' ') || String(year),
    sectionLabel: 'Open DOI · Crossref',
    abstract: {
      id: abstractRaw || fallbackAbstract,
      en: abstractRaw || fallbackAbstract,
    },
    keywords: subjects,
    methodologySummary: abstractRaw
      ? abstractRaw.slice(0, 220) + (abstractRaw.length > 220 ? '...' : '')
      : 'Analisis ilmiah terverifikasi melalui registri metadata Crossref DOI.',
    keyFindingsSummary: `Diterbitkan di ${venue} (${year}) dan telah dirujuk sebanyak ${citedBy} kali dalam literatur terindeks.`,
    researchGapSummary:
      'Tinjau teks lengkap PDF atau graf sitasi untuk memeriksa batasan sampel dan peluang replikasi studi.',
    isOpenAccess: Boolean(pdfLink) || Boolean(item.license),
    licenseLabel: Boolean(pdfLink) ? 'Open Access' : 'DOI Indexed',
    url,
    pdfUrl: String(pdfLink || ''),
    citedByCount: citedBy,
    downloadsCount: 0,
    pages: [abstractRaw || fallbackAbstract],
  };
}

async function searchCrossrefWorks(query: string, rows: number, offset: number): Promise<ScholarlyPaper[]> {
  try {
    const apiUrl = new URL('https://api.crossref.org/works');
    apiUrl.searchParams.set('query', query);
    apiUrl.searchParams.set('rows', String(rows));
    apiUrl.searchParams.set('offset', String(offset));
    apiUrl.searchParams.set('mailto', 'journal@vz.gay');

    const res = await fetch(apiUrl.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { message?: { items?: Array<Record<string, unknown>> } };
    const items = Array.isArray(data.message?.items) ? data.message!.items! : [];
    return items.map((item, idx) => mapCrossrefItemToPaper(item, idx));
  } catch {
    return [];
  }
}

function reconstructOpenAlexAbstract(inverted: Record<string, number[]> | null | undefined): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const words: string[] = [];
  for (const [token, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 1500) {
        words[pos] = token;
      }
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

async function searchOpenAlexWorks(query: string, perPage: number, page: number): Promise<ScholarlyPaper[]> {
  try {
    const apiUrl = new URL('https://api.openalex.org/works');
    apiUrl.searchParams.set('search', query);
    apiUrl.searchParams.set('per-page', String(perPage));
    apiUrl.searchParams.set('page', String(page));
    apiUrl.searchParams.set('mailto', 'journal@vz.gay');

    const res = await fetch(apiUrl.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const items = Array.isArray(data.results) ? data.results : [];

    return items.map((w, idx): ScholarlyPaper => {
      const rawDoi = String(w.doi ?? '').replace(/^https?:\/\/doi\.org\//i, '');
      const title = cleanXmlAndHtml(String(w.display_name ?? w.title ?? 'Untitled OpenAlex Work'));
      const year = Number(w.publication_year ?? new Date().getFullYear());
      const publishedAt = String(w.publication_date ?? `${year}-01-01`);
      const primaryLoc = (w.primary_location ?? {}) as Record<string, unknown>;
      const sourceObj = (primaryLoc.source ?? {}) as Record<string, unknown>;
      const venue = String(sourceObj.display_name ?? 'OpenAlex Indexed Venue');
      const oaObj = (w.open_access ?? {}) as Record<string, unknown>;
      const isOa = Boolean(oaObj.is_oa);
      const pdfUrl = String(primaryLoc.pdf_url ?? oaObj.oa_url ?? '');

      const authorships = Array.isArray(w.authorships)
        ? (w.authorships as Array<Record<string, unknown>>)
        : [];
      const authors = authorships
        .slice(0, 6)
        .map((a) => String(((a.author ?? {}) as Record<string, unknown>).display_name ?? ''))
        .filter(Boolean);

      const abstractText =
        reconstructOpenAlexAbstract(
          w.abstract_inverted_index as Record<string, number[]> | undefined,
        ) || `Publikasi ilmiah terindeks OpenAlex di ${venue} (${year}).`;

      const concepts = Array.isArray(w.concepts)
        ? (w.concepts as Array<Record<string, unknown>>)
            .slice(0, 4)
            .map((c) => String(c.display_name ?? ''))
            .filter(Boolean)
        : [];

      const citedBy = Number(w.cited_by_count ?? 0);
      const landingUrl = String(
        primaryLoc.landing_page_url ?? (rawDoi ? `https://doi.org/${rawDoi}` : w.id ?? ''),
      );

      return {
        id: rawDoi ? `openalex-${rawDoi}` : `openalex-${idx}-${year}`,
        doi: rawDoi,
        journalSlug: 'openalex',
        journalTitle: venue,
        source: 'openalex',
        title,
        authors: authors.length > 0 ? authors : ['OpenAlex Indexed Author'],
        affiliations: [],
        year,
        publishedAt,
        volumeIssue: String(year),
        sectionLabel: 'OpenAlex Graph',
        abstract: { id: abstractText, en: abstractText },
        keywords: concepts,
        methodologySummary: abstractText.slice(0, 220) + (abstractText.length > 220 ? '...' : ''),
        keyFindingsSummary: `Terindeks pada grafik pengetahuan OpenAlex dengan ${citedBy} sitasi tercatat.`,
        researchGapSummary:
          'Gunakan fitur AI Literature Matrix untuk membandingkan metodologi makalah ini dengan studi sejenis.',
        isOpenAccess: isOa,
        licenseLabel: isOa ? 'Open Access' : 'Indexed Metadata',
        url: landingUrl || 'https://journal.vz.gay',
        pdfUrl,
        citedByCount: citedBy,
        downloadsCount: 0,
        pages: [abstractText],
      };
    });
  } catch {
    return [];
  }
}

export async function executeFederatedScholarlySearch(
  options: FederatedSearchOptions,
): Promise<FederatedSearchResult> {
  const query = options.query.trim();
  const page = Math.max(1, options.page ?? 1);
  const sourceFilter = options.sourceFilter ?? 'all';
  const detectedDoi = extractNormalizedDoi(query);

  // Check Cloudflare KV cache for identical query (15 min TTL)
  const cacheKey = `vzj:search:v1:${sourceFilter}:${options.onlyOpenAccess ? 'oa' : 'all'}:${options.yearFrom ?? 0}:${page}:${query.toLowerCase()}`;
  if (options.kv && query.length > 0) {
    try {
      const cachedJson = await options.kv.get(cacheKey);
      if (cachedJson) {
        return JSON.parse(cachedJson) as FederatedSearchResult;
      }
    } catch {
      // Proceed on KV read miss
    }
  }

  const providersUsed: string[] = [];
  const collected: ScholarlyPaper[] = [];

  // 1. Direct DOI resolution when user pastes a DOI (`10.xxxx/...`)
  if (detectedDoi) {
    const resolved = await resolveDirectCrossrefDoi(detectedDoi);
    if (resolved) {
      collected.push(resolved);
      providersUsed.push('doi-resolver');
    }
  }

  // 2. Internal VZ Ecosystem Papers (Seed + Live OJS 3.6 MySQL via Hyperdrive)
  let ojsMysqlConnected = false;
  if (sourceFilter === 'all' || sourceFilter === 'vz-ojs') {
    const liveOjs = await searchLiveOjsArticles(
      options.hyperdrive,
      query,
      15,
      options.ojsBaseUrl ?? 'https://ojs.journal.vz.gay',
    );
    ojsMysqlConnected = liveOjs.connected;

    if (liveOjs.articles.length > 0) {
      providersUsed.push('vz-ojs-hyperdrive');
      for (const art of liveOjs.articles) {
        collected.push({
          id: `ojs-live-${art.submissionId}`,
          doi: art.doi,
          journalSlug: art.journalSlug,
          journalTitle: art.journalTitle,
          source: 'vz-ojs',
          title: art.title,
          subtitle: art.subtitle || undefined,
          authors: art.authors,
          affiliations: ['VZ Journal OJS Repository'],
          year: art.year,
          publishedAt: art.datePublished,
          volumeIssue: String(art.year),
          sectionLabel: 'VZ Journal · OJS',
          abstract: {
            id: art.abstractText || art.title,
            en: art.abstractText || art.title,
          },
          keywords: art.keywords,
          methodologySummary: art.abstractText.slice(0, 220) || 'Artikel terbit resmi di OJS VZ Journal.',
          keyFindingsSummary: `Diterbitkan di ${art.journalTitle} (${art.year}).`,
          researchGapSummary: 'Lihat naskah PDF penuh di ojs.journal.vz.gay.',
          isOpenAccess: true,
          licenseLabel: 'CC BY 4.0',
          url: art.ojsArticleUrl,
          pdfUrl: art.pdfGalleyUrl,
          citedByCount: 0,
          downloadsCount: 0,
          pages: [art.abstractText || art.title],
        });
      }
    }

    const qLower = query.toLowerCase();
    const matchingSeeds = SEED_SCHOLARLY_PAPERS.filter((p) => {
      if (!qLower) return true;
      return (
        p.title.toLowerCase().includes(qLower) ||
        p.doi.toLowerCase().includes(qLower) ||
        p.journalTitle.toLowerCase().includes(qLower) ||
        p.abstract.id.toLowerCase().includes(qLower) ||
        p.abstract.en.toLowerCase().includes(qLower) ||
        p.keywords.some((k) => k.toLowerCase().includes(qLower)) ||
        p.authors.some((a) => a.toLowerCase().includes(qLower))
      );
    });

    if (matchingSeeds.length > 0) {
      providersUsed.push('vz-flagship');
      collected.push(...matchingSeeds);
    }
  }

  // 3. Federated Global Open DOI Search (Crossref Polite Pool + OpenAlex in parallel)
  if (query.length > 0 && !detectedDoi && (sourceFilter === 'all' || sourceFilter === 'global-doi')) {
    const perSource = 14;
    const offset = (page - 1) * perSource;
    const [crossrefItems, openAlexItems] = await Promise.all([
      searchCrossrefWorks(query, perSource, offset),
      searchOpenAlexWorks(query, perSource, page),
    ]);

    if (crossrefItems.length > 0) {
      providersUsed.push('crossref');
      collected.push(...crossrefItems);
    }
    if (openAlexItems.length > 0) {
      providersUsed.push('openalex');
      collected.push(...openAlexItems);
    }
  }

  // Deduplicate by normalized DOI or lowercase title
  const seenKeys = new Set<string>();
  const deduped = collected.filter((paper) => {
    const key = paper.doi
      ? `doi:${paper.doi.toLowerCase()}`
      : `title:${paper.title.toLowerCase().slice(0, 90)}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);

    if (options.onlyOpenAccess && !paper.isOpenAccess) return false;
    if (options.yearFrom && paper.year < options.yearFrom) return false;
    return true;
  });

  const payload: FederatedSearchResult = {
    query,
    detectedDoi,
    page,
    totalReturned: deduped.length,
    ojsMysqlConnected,
    providersUsed,
    results: deduped,
  };

  if (options.kv && query.length > 0 && deduped.length > 0) {
    try {
      await options.kv.put(cacheKey, JSON.stringify(payload), { expirationTtl: 900 });
    } catch {
      // Non-fatal cache write failure
    }
  }

  return payload;
}
