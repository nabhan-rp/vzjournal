export type Lang = 'id' | 'en';

export type JournalHostRole = 'portal' | 'portal-alias' | 'ojs' | 'ojs-alias';

export type CanonicalJournalHost =
  | 'journal.vz.gay'
  | 'jurnal.vz.gay'
  | 'ojs.journal.vz.gay'
  | 'ojs.jurnal.vz.gay';

export interface BilingualText {
  id: string;
  en: string;
}

export interface HostRouteResolution {
  normalizedHost: string;
  canonicalHost: CanonicalJournalHost;
  role: JournalHostRole;
  isProductionVzDomain: boolean;
  redirectToUrl?: string;
}

export const VZ_ECOSYSTEM_LINKS = {
  portal: 'https://vz.gay',
  journal: 'https://journal.vz.gay',
  jurnalAlias: 'https://jurnal.vz.gay',
  ojsEngine: 'https://ojs.journal.vz.gay',
  library: 'https://library.vz.gay',
  books: 'https://books.vz.gay',
  comic: 'https://comic.vz.gay',
  manga: 'https://manga.vz.gay',
  science: 'https://science.vz.gay',
  knowledge: 'https://knowledge.vz.gay',
  desk: 'https://desk.vz.gay',
  builder: 'https://builder.vz.gay',
  forum: 'https://forum.vz.gay',
  search: 'https://search.vz.gay',
  links: 'https://links.vz.gay',
  shortlink: 'https://imy.li',
  edu: 'https://edu.vz.gay',
  green: 'https://green.vz.gay',
  fit: 'https://fit.vz.gay',
  accounts: 'https://accounts.vz.gay',
  myAccount: 'https://myaccount.vz.gay',
  support: 'https://support.vz.gay',
} as const;

const PRODUCTION_VZ_JOURNAL_HOSTS = new Set<string>([
  'journal.vz.gay',
  'jurnal.vz.gay',
  'ojs.journal.vz.gay',
  'ojs.jurnal.vz.gay',
]);

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return 'journal.vz.gay';
  const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.replace(/:\d+$/, '').replace(/^www\./, '') || 'journal.vz.gay';
}

export function isProductionVzJournalHost(rawHost: string | null | undefined): boolean {
  const cleaned = normalizeHostname(rawHost);
  return PRODUCTION_VZ_JOURNAL_HOSTS.has(cleaned);
}

/**
 * Resolves incoming hostname across the 4 multi-subdomain routes:
 * - `journal.vz.gay`     -> Canonical VZ Journal Portal & AI Research Studio
 * - `jurnal.vz.gay`      -> Official Indonesian Alias (serves Portal UI directly with canonical SEO link to journal.vz.gay)
 * - `ojs.journal.vz.gay` -> Canonical OJS 3.6.0.0 Editorial & Publishing Engine
 * - `ojs.jurnal.vz.gay`  -> Official Alias (301 permanent redirect to `ojs.journal.vz.gay` preserving path & query for Google Scholar / DOI citation integrity)
 */
export function resolveJournalHost(
  rawHost: string | null | undefined,
  pathname = '/',
  search = '',
): HostRouteResolution {
  const normalizedHost = normalizeHostname(rawHost);
  const isProd = PRODUCTION_VZ_JOURNAL_HOSTS.has(normalizedHost);

  if (normalizedHost === 'ojs.jurnal.vz.gay') {
    return {
      normalizedHost,
      canonicalHost: 'ojs.journal.vz.gay',
      role: 'ojs-alias',
      isProductionVzDomain: true,
      redirectToUrl: `https://ojs.journal.vz.gay${pathname}${search}`,
    };
  }

  if (normalizedHost === 'ojs.journal.vz.gay' || normalizedHost.startsWith('ojs.')) {
    return {
      normalizedHost,
      canonicalHost: 'ojs.journal.vz.gay',
      role: 'ojs',
      isProductionVzDomain: isProd,
    };
  }

  if (normalizedHost === 'jurnal.vz.gay') {
    return {
      normalizedHost,
      canonicalHost: 'journal.vz.gay',
      role: 'portal-alias',
      isProductionVzDomain: true,
    };
  }

  return {
    normalizedHost,
    canonicalHost: 'journal.vz.gay',
    role: 'portal',
    isProductionVzDomain: isProd,
  };
}
