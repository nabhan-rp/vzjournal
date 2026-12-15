import { detectRequestRoute } from '@/lib/seoMetadata';

export async function GET() {
  const route = await detectRequestRoute();
  const origin = `https://${route.portalHost}`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>VZ Journal</ShortName>
  <Description>Pencarian Jurnal Ilmiah, Open DOI, Crossref, &amp; OpenAlex di ${route.portalHost}</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="text/html" method="get" template="${origin}/search?q={searchTerms}" />
</OpenSearchDescription>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/opensearchdescription+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
