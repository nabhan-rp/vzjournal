import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import {
  listOwnerShelfItems,
  removeOwnerShelfItem,
  saveItemToOwnerShelf,
} from '@/lib/portalD1Repo';
import { readPortalSession } from '@/lib/vzPortalAuth';

function sanitizeOwnerKey(raw: string | null): string {
  const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9._@|-]/g, '');
  return cleaned.slice(0, 96);
}

function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = (request.headers.get('Sec-Fetch-Site') ?? '').toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }
  const originHeader = request.headers.get('Origin');
  if (!originHeader) {
    return false;
  }
  try {
    const reqUrl = new URL(request.url);
    const origUrl = new URL(originHeader);
    return origUrl.host.toLowerCase() === reqUrl.host.toLowerCase();
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const env = getCloudflareEnv();
  const url = new URL(request.url);
  const session = await readPortalSession(request, env);
  const ownerKey =
    session?.sub ||
    sanitizeOwnerKey(
      url.searchParams.get('owner') ?? request.headers.get('x-vz-shelf-owner'),
    );

  if (!ownerKey) {
    return NextResponse.json({ ok: true, items: [] });
  }

  const items = await listOwnerShelfItems(env.JOURNAL_PORTAL_DB, ownerKey);
  return NextResponse.json({ ok: true, items });
}

export async function POST(request: Request) {
  const env = getCloudflareEnv();
  const session = await readPortalSession(request, env);
  if (!session && !isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const ownerKey = session?.sub || sanitizeOwnerKey(String(body.ownerKey ?? ''));
  const paperId = String(body.paperId ?? '').trim();
  const title = String(body.title ?? '').trim();

  if (!ownerKey || !paperId || !title) {
    return NextResponse.json(
      { ok: false, error: 'ownerKey, paperId, and title are required' },
      { status: 400 },
    );
  }

  const outcome = await saveItemToOwnerShelf(env.JOURNAL_PORTAL_DB, {
    ownerKey,
    collectionName: String(body.collectionName ?? 'Riset Utama'),
    paperId,
    doi: String(body.doi ?? ''),
    title,
    authors: String(body.authors ?? 'Scholarly Author'),
    venue: String(body.venue ?? 'VZ Journal'),
    year: Number(body.year ?? new Date().getFullYear()),
    url: String(body.url ?? 'https://journal.vz.gay'),
    pdfUrl: String(body.pdfUrl ?? ''),
    notes: String(body.notes ?? ''),
  });

  return NextResponse.json({ ok: true, ...outcome });
}

export async function DELETE(request: Request) {
  const env = getCloudflareEnv();
  const url = new URL(request.url);
  const session = await readPortalSession(request, env);
  if (!session && !isSameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const ownerKey = session?.sub || sanitizeOwnerKey(url.searchParams.get('owner'));
  const paperId = (url.searchParams.get('paperId') ?? '').trim();

  if (!ownerKey || !paperId) {
    return NextResponse.json(
      { ok: false, error: 'owner and paperId query params are required' },
      { status: 400 },
    );
  }

  const deleted = await removeOwnerShelfItem(env.JOURNAL_PORTAL_DB, ownerKey, paperId);
  return NextResponse.json({ ok: true, deleted });
}
