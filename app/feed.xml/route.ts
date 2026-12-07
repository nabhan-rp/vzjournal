import { getSeedScholarlyPapers } from '@/lib/portalD1Repo';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function GET() {
  const papers = getSeedScholarlyPapers();
  const itemsXml = papers
    .map(
      (p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(p.url)}</link>
      <guid isPermaLink="false">${escapeXml(p.doi || p.id)}</guid>
      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>
      <description>${escapeXml(p.abstract.id)}</description>
      <category>${escapeXml(p.journalTitle)}</category>
    </item>`,
    )
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>VZ Journal — Open-Access Scholarly Feed (journal.vz.gay)</title>
    <link>https://journal.vz.gay</link>
    <description>Publikasi riset akses terbuka terbaru dari ekosistem VZ Journal &amp; OJS 3.6.</description>
    <language>id-ID</language>
${itemsXml}
  </channel>
</rss>`;

  return new Response(rss, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  });
}
