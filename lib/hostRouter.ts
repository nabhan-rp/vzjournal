export type Lang = 'id' | 'en';

export type JournalHostRole = 'portal' | 'portal-alias' | 'ojs' | 'ojs-alias';

export type CanonicalJournalHost = string;

export interface BilingualText {
  id: string;
  en: string;
}

export interface HostRouteResolution {
  normalizedHost: string;
  canonicalHost: CanonicalJournalHost;
  role: JournalHostRole;
  isProductionVzDomain: boolean;
  apex: string;
  portalHost: string;
  jurnalAliasHost: string;
  ojsHost: string;
  redirectToUrl?: string;
}

export const ALLOWED_APEX_DOMAINS = ['vz.gay', 'imy.li'] as const;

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

function extractApprovedApex(normalizedHost: string): {
  subPrefix: 'journal' | 'jurnal' | 'ojs.journal' | 'ojs.jurnal';
  apex: string;
} | null {
  for (const apex of ALLOWED_APEX_DOMAINS) {
    if (normalizedHost === `ojs.jurnal.${apex}`) {
      return { subPrefix: 'ojs.jurnal', apex };
    }
    if (normalizedHost === `ojs.journal.${apex}`) {
      return { subPrefix: 'ojs.journal', apex };
    }
    if (normalizedHost === `jurnal.${apex}`) {
      return { subPrefix: 'jurnal', apex };
    }
    if (normalizedHost === `journal.${apex}`) {
      return { subPrefix: 'journal', apex };
    }
  }
  return null;
}

export function normalizeHostname(rawHost: string | null | undefined): string {
  if (!rawHost) return 'journal.vz.gay';
  const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  return first.replace(/:\d+$/, '').replace(/^www\./, '') || 'journal.vz.gay';
}

export function isProductionVzJournalHost(rawHost: string | null | undefined): boolean {
  return extractApprovedApex(normalizeHostname(rawHost)) !== null;
}

/**
 * Resolves incoming hostname across multi-apex subdomain routes (`vz.gay`, `imy.li`):
 * - `journal.<apex>`     -> Canonical VZ Journal Portal & Research Studio
 * - `jurnal.<apex>`      -> Official Indonesian Alias (serves Portal UI with canonical SEO link to `journal.<apex>`)
 * - `ojs.journal.<apex>` -> Canonical OJS 3.6.0.0 Editorial & Publishing Engine
 * - `ojs.jurnal.<apex>`  -> Official Alias (301 permanent redirect to `ojs.journal.<apex>` preserving path & query)
 */
export function resolveJournalHost(
  rawHost: string | null | undefined,
  pathname = '/',
  search = '',
): HostRouteResolution {
  const normalizedHost = normalizeHostname(rawHost);
  const matched = extractApprovedApex(normalizedHost);
  const apex = matched?.apex ?? 'vz.gay';
  const portalHost = `journal.${apex}`;
  const jurnalAliasHost = `jurnal.${apex}`;
  const ojsHost = `ojs.journal.${apex}`;

  if (matched?.subPrefix === 'ojs.jurnal') {
    return {
      normalizedHost,
      canonicalHost: ojsHost,
      role: 'ojs-alias',
      isProductionVzDomain: true,
      apex,
      portalHost,
      jurnalAliasHost,
      ojsHost,
      redirectToUrl: `https://${ojsHost}${pathname}${search}`,
    };
  }

  if (matched?.subPrefix === 'ojs.journal' || normalizedHost.startsWith('ojs.')) {
    return {
      normalizedHost,
      canonicalHost: ojsHost,
      role: 'ojs',
      isProductionVzDomain: matched !== null,
      apex,
      portalHost,
      jurnalAliasHost,
      ojsHost,
    };
  }

  if (matched?.subPrefix === 'jurnal' || normalizedHost.startsWith('jurnal.')) {
    return {
      normalizedHost,
      canonicalHost: portalHost,
      role: 'portal-alias',
      isProductionVzDomain: matched !== null,
      apex,
      portalHost,
      jurnalAliasHost,
      ojsHost,
    };
  }

  return {
    normalizedHost,
    canonicalHost: portalHost,
    role: 'portal',
    isProductionVzDomain: matched !== null,
    apex,
    portalHost,
    jurnalAliasHost,
    ojsHost,
  };
}
