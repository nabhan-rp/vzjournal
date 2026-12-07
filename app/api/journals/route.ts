import { NextResponse } from 'next/server';
import { getCloudflareEnv, getHyperdriveBinding } from '@/lib/cloudflareEnv';
import { fetchLiveOjsJournals } from '@/lib/ojsHyperdriveRepo';
import { getPortalFlagshipJournals } from '@/lib/portalD1Repo';

export async function GET() {
  const env = getCloudflareEnv();
  const [portalJournals, liveOjs] = await Promise.all([
    getPortalFlagshipJournals(env.JOURNAL_PORTAL_DB),
    fetchLiveOjsJournals(
      getHyperdriveBinding(env, 'HYPERDRIVE'),
      env.APP_OJS_URL ?? 'https://ojs.journal.vz.gay',
    ),
  ]);

  // Enrich portal journal definitions with live MySQL article counts if matching slug exists in OJS
  const liveBySlug = new Map(liveOjs.journals.map((j) => [j.slug.toLowerCase(), j]));
  const merged = portalJournals.map((j) => {
    const live = liveBySlug.get(j.slug.toLowerCase());
    if (!live) return j;
    return {
      ...j,
      eIssn: live.onlineIssn || j.eIssn,
      pIssn: live.printIssn || j.pIssn,
      publishedCount: live.publishedArticlesCount > 0 ? live.publishedArticlesCount : j.publishedCount,
      ojsUrl: live.ojsUrl || j.ojsUrl,
    };
  });

  // Append any additional OJS journals created in dashboard that aren't in portal seed yet
  for (const live of liveOjs.journals) {
    if (!merged.some((m) => m.slug.toLowerCase() === live.slug.toLowerCase())) {
      merged.push({
        slug: live.slug,
        acronym: live.acronym,
        title: { id: live.name, en: live.name },
        tagline: {
          id: live.description || 'Jurnal Akses Terbuka Ekosistem VZ',
          en: live.description || 'VZ Ecosystem Open-Access Journal',
        },
        scope: {
          id: live.description || 'Jurnal ilmiah peer-reviewed yang dikelola di ojs.journal.vz.gay.',
          en: live.description || 'Peer-reviewed journal hosted on ojs.journal.vz.gay.',
        },
        eIssn: live.onlineIssn || 'Pending ISSN',
        pIssn: live.printIssn,
        frequency: 'Berkala',
        discipline: 'Multidisciplinary',
        editorInChief: 'VZ Editorial Board',
        avgFirstDecisionDays: 21,
        acceptanceRatePct: 35,
        accentHex: '#1D4ED8',
        currentIssueLabel: 'Current Issue',
        ojsUrl: live.ojsUrl,
        indexedIn: ['Crossref DOI', 'Google Scholar', 'OAI-PMH 2.0'],
        publishedCount: live.publishedArticlesCount,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    hyperdriveConnected: liveOjs.connected,
    count: merged.length,
    journals: merged,
  });
}
