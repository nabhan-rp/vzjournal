import {
  SEED_CALL_FOR_PAPERS,
  SEED_FLAGSHIP_JOURNALS,
  SEED_SCHOLARLY_PAPERS,
} from '@/lib/seedCatalog';

export async function GET() {
  const sections = [
    '# VZ Journal — Complete Ecosystem & Publications Reference (llms-full.txt)',
    '',
    'Operated by PT Galeri Langkah Bahagia Yuwana (galbay) within the vz.gay ecosystem.',
    'Connected services: library.vz.gay, science.vz.gay, desk.vz.gay, builder.vz.gay, forum.vz.gay, search.vz.gay, accounts.vz.gay.',
    '',
    '## 1. Flagship Open-Access Journals',
    ...SEED_FLAGSHIP_JOURNALS.map(
      (j) =>
        `### ${j.title.en} (${j.acronym})\n- e-ISSN: ${j.eIssn}\n- Frequency: ${j.frequency}\n- Discipline: ${j.discipline}\n- OJS URL: ${j.ojsUrl}\n- Scope: ${j.scope.en}\n`,
    ),
    '## 2. Featured Open-Access Research Papers & Reproducible Datasets',
    ...SEED_SCHOLARLY_PAPERS.map(
      (p) =>
        `### ${p.title}\n- DOI: https://doi.org/${p.doi}\n- Authors: ${p.authors.join(', ')}\n- Venue: ${p.journalTitle} (${p.volumeIssue})\n- License: ${p.licenseLabel}\n- Abstract: ${p.abstract.en}\n`,
    ),
    '## 3. Open Call for Papers (Diamond Open Access · Zero APC)',
    ...SEED_CALL_FOR_PAPERS.map(
      (c) =>
        `### ${c.issueTheme.en}\n- Journal: ${c.journalTitle}\n- Deadline: ${c.submissionDeadline}\n- Topics: ${c.topics.join(', ')}\n`,
    ),
  ];

  return new Response(sections.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
