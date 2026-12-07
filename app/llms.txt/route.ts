import { SEED_CALL_FOR_PAPERS, SEED_FLAGSHIP_JOURNALS } from '@/lib/seedCatalog';

export async function GET() {
  const lines = [
    '# VZ Journal (journal.vz.gay · jurnal.vz.gay · ojs.journal.vz.gay)',
    '',
    '> Hybrid Serverless Academic Publishing & AI Research Studio for the vz.gay ecosystem, operated by PT Galeri Langkah Bahagia Yuwana (galbay).',
    '',
    '## Architecture & Subdomains',
    '- `https://journal.vz.gay` (alias `https://jurnal.vz.gay`): Main Discovery Portal, Open DOI Federated Search (Crossref + OpenAlex), AI Literature Matrix Studio, Interactive Citation Graph, Manuscript IMRaD Pre-Checker, Call for Papers Hub, & 3D Issue Flipbook Reader (`vinext` on Cloudflare Workers + D1 + Hyperdrive + Workers AI).',
    '- `https://ojs.journal.vz.gay` (alias `https://ojs.jurnal.vz.gay`): Peer-reviewed Open Journal Systems (OJS 3.6.0.0) editorial engine running on scale-to-zero Cloudflare Containers (FrankenPHP) with Cloudflare R2 dual-zone manuscript storage, KV stateless sessions, and MySQL via Cloudflare Hyperdrive.',
    '',
    '## Flagship Journals',
    ...SEED_FLAGSHIP_JOURNALS.map(
      (j) => `- **${j.title.en}** (${j.acronym}, e-ISSN ${j.eIssn}): ${j.ojsUrl} — ${j.tagline.en}`,
    ),
    '',
    '## Active Call for Papers',
    ...SEED_CALL_FOR_PAPERS.map(
      (c) =>
        `- **${c.issueTheme.en}** (${c.journalTitle}, Deadline: ${c.submissionDeadline}, ${c.apcFeeLabel})`,
    ),
    '',
    '## Machine-Readable Endpoints',
    '- Full AI Manifest: https://journal.vz.gay/llms-full.txt',
    '- RSS 2.0 Scholarly Feed: https://journal.vz.gay/feed.xml',
    '- OpenSearch Discovery: https://journal.vz.gay/opensearch.xml',
    '- OAI-PMH 2.0 Harvester: https://ojs.journal.vz.gay/index/oai',
  ];

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
