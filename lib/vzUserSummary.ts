import { timingSafeEquals } from '../cloudflare/security';
import { getHyperdriveBinding } from './cloudflareEnv';
import { lookupOjsScholarReadOnly } from './ojsHyperdriveRepo';
import { getReadOnlyUserShelfSummary } from './portalD1Repo';

function normalizeTimestampIso(values: Array<string | null | undefined>): string | null {
  let latestMs = 0;
  let latestIso: string | null = null;
  for (const raw of values) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = new Date(ms).toISOString();
    }
  }
  return latestIso;
}

/**
 * Strictly READ-ONLY internal summary endpoint consumed by `myaccount.vz.gay` (`vzdashboard`)
 * via Service Binding (`GET /internal/v1/user-summary`).
 */
export async function handleInternalUserSummary(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET') {
    return Response.json(
      { ok: false, error: 'METHOD_NOT_ALLOWED' },
      { status: 405, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } },
    );
  }

  const envRecord = env as unknown as Record<string, unknown>;
  const expectedSecret =
    typeof envRecord.INTERNAL_RPC_SECRET === 'string'
      ? envRecord.INTERNAL_RPC_SECRET.trim()
      : '';

  if (!expectedSecret) {
    return Response.json(
      { ok: false, error: 'INTERNAL_RPC_NOT_CONFIGURED' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } },
    );
  }

  const providedSecret = (request.headers.get('X-VZ-Internal-Secret') ?? '').trim();
  if (!(await timingSafeEquals(expectedSecret, providedSecret))) {
    return Response.json(
      { ok: false, error: 'UNAUTHORIZED_INTERNAL_RPC' },
      { status: 401, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } },
    );
  }

  const vzSub = (request.headers.get('X-VZ-User-Sub') ?? '').trim();
  const legacySub = (request.headers.get('X-VZ-Legacy-Sub') ?? '').trim();
  const userEmail = (request.headers.get('X-VZ-User-Email') ?? '').trim().toLowerCase();
  const vzMail = (
    request.headers.get('X-VZ-Mail') ??
    request.headers.get('X-VZ-User-VzMail') ??
    ''
  )
    .trim()
    .toLowerCase();

  if (!vzSub && !legacySub && !userEmail && !vzMail) {
    return Response.json(
      { ok: false, error: 'MISSING_USER_IDENTITY' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' } },
    );
  }

  const candidateKeys = [vzSub, legacySub, userEmail, vzMail].filter(Boolean);
  const emails = [userEmail, vzMail].filter((e) => e.includes('@'));

  const [d1Summary, ojsMatch] = await Promise.all([
    getReadOnlyUserShelfSummary(env.JOURNAL_PORTAL_DB, candidateKeys),
    lookupOjsScholarReadOnly(getHyperdriveBinding(env, 'HYPERDRIVE'), { emails }),
  ]);

  const manuscriptAndReviewCount =
    ojsMatch.authoredSubmissionsCount + ojsMatch.activeReviewsCount;
  const shelfCount = d1Summary.shelfCount;
  const itemCount = manuscriptAndReviewCount + shelfCount;
  const lastActivityAt = normalizeTimestampIso([
    d1Summary.lastSavedAt,
    ojsMatch.lastActivityAt,
  ]);

  let headline: string;
  let summaryEn: string;
  if (manuscriptAndReviewCount > 0 && shelfCount > 0) {
    headline = `${manuscriptAndReviewCount} naskah ilmiah & ulasan aktif · ${shelfCount} artikel tersimpan`;
    summaryEn = `${manuscriptAndReviewCount} active manuscripts & reviews · ${shelfCount} saved articles`;
  } else if (manuscriptAndReviewCount > 0) {
    headline = `${manuscriptAndReviewCount} naskah ilmiah & ulasan aktif`;
    summaryEn = `${manuscriptAndReviewCount} active manuscripts & reviews`;
  } else if (shelfCount > 0) {
    headline = `${shelfCount} artikel ilmiah tersimpan di Rak Riset`;
    summaryEn = `${shelfCount} scholarly articles saved in Research Shelf`;
  } else {
    headline = 'Siap menelusuri jurnal & mengirim naskah ilmiah';
    summaryEn = 'Ready to explore journals & submit manuscripts';
  }

  return Response.json(
    {
      serviceId: 'vzjournal',
      status: 'active',
      hasActivity: itemCount > 0,
      headline,
      summaryId: headline,
      summaryEn,
      itemCount,
      lastActivityAt,
      highlights: [
        {
          label: 'Naskah & artikel',
          labelId: 'Naskah & artikel',
          labelEn: 'Papers & saved items',
          value: String(itemCount),
        },
        {
          label: 'Portal',
          labelId: 'Portal',
          labelEn: 'Portal',
          value: 'journal.vz.gay',
        },
      ],
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      },
    },
  );
}
