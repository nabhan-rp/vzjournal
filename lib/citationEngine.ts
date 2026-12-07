import type { CitationStyle, PaperDataset, ScholarlyPaper } from './seedCatalog';

export interface CitatableWork {
  id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  doi?: string;
  url: string;
  volumeIssue?: string;
}

function makeBibtexKey(work: CitatableWork): string {
  const firstAuthor = work.authors[0] ?? 'vzauthor';
  const lastToken =
    firstAuthor
      .trim()
      .split(/\s+/)
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'vz';
  const firstTitleWord =
    work.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .find((w) => w.length > 3) || 'study';
  return `${lastToken}${work.year}${firstTitleWord}`;
}

export function formatSingleCitation(work: CitatableWork, style: CitationStyle): string {
  const authorsJoined = work.authors.length > 0 ? work.authors.join(', ') : 'VZ Editorial';
  const doiUrl = work.doi
    ? work.doi.startsWith('http')
      ? work.doi
      : `https://doi.org/${work.doi}`
    : work.url;
  const volPart = work.volumeIssue ? `, ${work.volumeIssue}` : '';

  switch (style) {
    case 'apa':
      return `${authorsJoined} (${work.year}). ${work.title}. ${work.venue}${volPart}. ${doiUrl}`;
    case 'ieee':
      return `${authorsJoined}, "${work.title}," ${work.venue}${volPart}, ${work.year}. [Online]. Available: ${doiUrl}`;
    case 'mla':
      return `${authorsJoined}. "${work.title}." ${work.venue}${volPart}, ${work.year}, ${doiUrl}.`;
    case 'chicago':
      return `${authorsJoined}. ${work.year}. "${work.title}." ${work.venue}${volPart}. ${doiUrl}.`;
    case 'bibtex': {
      const key = makeBibtexKey(work);
      const bibAuthors = work.authors.join(' and ') || 'VZ Editorial';
      return [
        `@article{${key},`,
        `  title = {${work.title}},`,
        `  author = {${bibAuthors}},`,
        `  journal = {${work.venue}},`,
        `  year = {${work.year}},`,
        work.doi ? `  doi = {${work.doi.replace(/^https?:\/\/doi\.org\//i, '')}},` : null,
        `  url = {${doiUrl}}`,
        `}`,
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'ris': {
      const lines = [
        'TY  - JOUR',
        `TI  - ${work.title}`,
        ...work.authors.map((a) => `AU  - ${a}`),
        `JO  - ${work.venue}`,
        `PY  - ${work.year}`,
      ];
      if (work.doi) {
        lines.push(`DO  - ${work.doi.replace(/^https?:\/\/doi\.org\//i, '')}`);
      }
      lines.push(`UR  - ${doiUrl}`, 'ER  - ');
      return lines.join('\n');
    }
  }
}

export function formatBatchBibliography(works: CitatableWork[], style: CitationStyle): string {
  const separator = style === 'bibtex' || style === 'ris' ? '\n\n' : '\n\n';
  return works.map((w) => formatSingleCitation(w, style)).join(separator);
}

export function paperToCitatable(paper: ScholarlyPaper): CitatableWork {
  return {
    id: paper.id,
    title: paper.title,
    authors: paper.authors,
    year: paper.year,
    venue: paper.journalTitle,
    doi: paper.doi,
    url: paper.url,
    volumeIssue: paper.volumeIssue,
  };
}

export function datasetToCsvString(dataset: PaperDataset): string {
  const escapeCell = (val: string | number | undefined): string => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headerLine = dataset.columns
    .map((col) => escapeCell(col.unit ? `${col.label} (${col.unit})` : col.label))
    .join(',');

  const rowLines = dataset.rows.map((row) =>
    dataset.columns.map((col) => escapeCell(row[col.key])).join(','),
  );

  return [headerLine, ...rowLines].join('\n');
}
