import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { SEED_FLAGSHIP_JOURNALS } from '@/lib/seedCatalog';
import { extractClientIp, verifyTurnstileToken } from '@/lib/turnstileVerify';

interface MatrixPaperInput {
  id: string;
  title: string;
  authors: string[];
  year: number;
  venue: string;
  doi?: string;
  abstract: string;
  methodologySummary?: string;
  keyFindingsSummary?: string;
  researchGapSummary?: string;
}

interface MatrixRowOutput {
  paperId: string;
  citationLabel: string;
  doi: string;
  methodology: string;
  keyFindings: string;
  researchGap: string;
}

interface PrecheckReport {
  overallScore: number;
  readinessLabel: string;
  recommendedJournalSlug: string;
  recommendedJournalTitle: string;
  imradChecks: Array<{
    section: string;
    passed: boolean;
    feedback: string;
  }>;
  aiSuggestions: string[];
}

async function runWorkersAiText(
  ai: Ai | undefined,
  model: string,
  systemPrompt: string,
  userPrompt: string,
): Promise<string | null> {
  if (!ai || typeof ai.run !== 'function') return null;
  try {
    const result = (await ai.run(model as Parameters<Ai['run']>[0], {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 900,
      temperature: 0.2,
    })) as { response?: string };
    return typeof result?.response === 'string' && result.response.trim().length > 0
      ? result.response.trim()
      : null;
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'workers_ai_inference_fallback',
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
}

function buildDeterministicPrecheck(
  title: string,
  abstractText: string,
  referencesText: string,
  lang: 'id' | 'en',
): PrecheckReport {
  const words = abstractText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lower = `${title} ${abstractText}`.toLowerCase();

  const hasBackground =
    /latar belakang|masalah|tujuan|tantangan|problem|background|objective|aim|challenge/i.test(
      abstractText,
    ) || wordCount >= 40;
  const hasMethods =
    /metode|metodologi|eksperimen|survei|evaluasi|algoritma|arsitektur|dataset|method|experiment|architecture|evaluation|benchmark/i.test(
      abstractText,
    );
  const hasResults =
    /hasil|menunjukkan|meningkat|menurunkan|akurasi|latensi|%\b|signifikan|result|demonstrate|achieve|reduce|improve/i.test(
      abstractText,
    );
  const hasDiscussion =
    /implikasi|kesimpulan|kontribusi|rekomendasi|batasan|conclusion|implication|contribution|future|limitation/i.test(
      abstractText,
    );

  const refLines = referencesText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 12);
  const doiRefsCount = (referencesText.match(/10\.\d{4,9}\//g) ?? []).length;

  let recommended = SEED_FLAGSHIP_JOURNALS[0];
  if (/ekologi|karbon|kesehatan|lingkungan|ecology|carbon|health|ergonomic/i.test(lower)) {
    recommended = SEED_FLAGSHIP_JOURNALS[2];
  } else if (/ai|llm|machine learning|dataset|sitasi|scientometrics|rag|data/i.test(lower)) {
    recommended = SEED_FLAGSHIP_JOURNALS[1];
  } else if (/desain|ui|ux|flipbook|komik|manga|budaya|media|reading|human/i.test(lower)) {
    recommended = SEED_FLAGSHIP_JOURNALS[3];
  }

  let score = 35;
  if (title.trim().length >= 25) score += 12;
  if (wordCount >= 120 && wordCount <= 350) score += 15;
  else if (wordCount >= 60) score += 8;
  if (hasBackground) score += 9;
  if (hasMethods) score += 10;
  if (hasResults) score += 10;
  if (hasDiscussion) score += 5;
  if (refLines.length >= 5) score += 4;
  score = Math.min(98, score);

  const readinessLabel =
    score >= 82
      ? lang === 'id'
        ? 'Siap Dikirim ke OJS Peer-Review'
        : 'Ready for OJS Peer-Review Submission'
      : score >= 62
        ? lang === 'id'
          ? 'Perlu Penyempurnaan Minor IMRaD'
          : 'Needs Minor IMRaD Refinement'
        : lang === 'id'
          ? 'Draf Awal — Lengkapi Struktur IMRaD'
          : 'Early Draft — Complete IMRaD Structure';

  const imradChecks = [
    {
      section: 'Introduction & Objective',
      passed: hasBackground,
      feedback: hasBackground
        ? lang === 'id'
          ? 'Konteks permasalahan dan tujuan riset sudah teridentifikasi.'
          : 'Problem context and research objective are clearly stated.'
        : lang === 'id'
          ? 'Tambahkan 1–2 kalimat pembuka yang menegaskan masalah & tujuan spesifik penelitian.'
          : 'Add 1–2 opening sentences stating the specific problem and study objective.',
    },
    {
      section: 'Methods & Experimental Design',
      passed: hasMethods,
      feedback: hasMethods
        ? lang === 'id'
          ? 'Pendekatan metodologi / desain sistem sudah disebutkan dalam abstrak.'
          : 'Methodology or system design approach is explicitly described.'
        : lang === 'id'
          ? 'Sebutkan metode, instrumen, ukuran sampel, atau arsitektur yang diuji secara eksplisit.'
          : 'Explicitly state the research method, sample size, or architecture evaluated.',
    },
    {
      section: 'Quantitative / Empirical Results',
      passed: hasResults,
      feedback: hasResults
        ? lang === 'id'
          ? 'Temuan utama / metrik terukur sudah dicantumkan.'
          : 'Key empirical findings or quantitative metrics are present.'
        : lang === 'id'
          ? 'Sertakan angka atau temuan konkret (misal persentase peningkatan, latensi, atau skor F1/p-value).'
          : 'Include concrete empirical numbers (e.g., latency, accuracy percentage, or effect size).',
    },
    {
      section: 'Conclusion & References DOI Hygiene',
      passed: hasDiscussion && refLines.length >= 3,
      feedback:
        lang === 'id'
          ? `Terdeteksi ${refLines.length} baris daftar pustaka (${doiRefsCount} mencantumkan DOI eksplisit) dan ${wordCount} kata abstrak (ideal: 150–250 kata).`
          : `Detected ${refLines.length} reference entries (${doiRefsCount} include explicit DOIs) and ${wordCount} abstract words (ideal: 150–250 words).`,
    },
  ];

  const aiSuggestions: string[] = [];
  if (wordCount < 120) {
    aiSuggestions.push(
      lang === 'id'
        ? `Panjang abstrak saat ini ${wordCount} kata; perluas menjadi 150–250 kata agar lolos skrining awal editor OJS.`
        : `Abstract length is ${wordCount} words; expand to 150–250 words to pass initial OJS editorial screening.`,
    );
  }
  if (doiRefsCount < Math.ceil(refLines.length * 0.5) && refLines.length > 0) {
    aiSuggestions.push(
      lang === 'id'
        ? 'Cantumkan tautan DOI penuh (https://doi.org/10.xxxx/...) pada setiap referensi jurnal agar plugin Crossref OJS dapat menautkan sitasi otomatis.'
        : 'Include full DOI URLs (https://doi.org/10.xxxx/...) on journal references for automatic Crossref OJS citation linking.',
    );
  }
  aiSuggestions.push(
    lang === 'id'
      ? `Jurnal ekosistem VZ yang paling selaras dengan topik Anda: ${recommended.title.id} (${recommended.acronym} · e-ISSN ${recommended.eIssn}).`
      : `Best-matching VZ ecosystem journal for your manuscript: ${recommended.title.en} (${recommended.acronym} · e-ISSN ${recommended.eIssn}).`,
  );

  return {
    overallScore: score,
    readinessLabel,
    recommendedJournalSlug: recommended.slug,
    recommendedJournalTitle: recommended.title[lang],
    imradChecks,
    aiSuggestions,
  };
}

export async function POST(request: Request) {
  const env = getCloudflareEnv();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request' }, { status: 400 });
  }

  const mode = String(body.mode ?? 'qa');
  const expectedAction =
    mode === 'matrix' ? 'matrix_synthesis' : mode === 'precheck' ? 'precheck' : 'paper_qa';
  const token = body['cf-turnstile-response'] ?? body.token;
  const verdict = await verifyTurnstileToken({
    token,
    expectedAction,
    remoteIp: extractClientIp(request.headers),
    env,
  });
  if (!verdict.ok) {
    return NextResponse.json(
      { ok: false, error: 'Verifikasi keamanan gagal. Silakan muat ulang pemeriksaan.' },
      { status: 403 },
    );
  }

  const lang: 'id' | 'en' = body.lang === 'en' ? 'en' : 'id';
  const fastModel = env.WORKERS_AI_FAST_MODEL ?? '@cf/meta/llama-3.1-8b-instruct-fast';
  const reasoningModel =
    env.WORKERS_AI_REASONING_MODEL ?? '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

  // --- MODE 1: AI Literature Matrix Synthesis ---
  if (mode === 'matrix') {
    const papers = (Array.isArray(body.papers) ? body.papers : []).slice(
      0,
      6,
    ) as MatrixPaperInput[];
    if (papers.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'Select at least 1 paper to build a Literature Matrix' },
        { status: 400 },
      );
    }

    const rows: MatrixRowOutput[] = papers.map((p, idx) => ({
      paperId: p.id,
      citationLabel: `[${idx + 1}] ${p.authors[0] ?? 'Author'} (${p.year})`,
      doi: p.doi || 'Open Access',
      methodology:
        p.methodologySummary ||
        p.abstract.slice(0, 180) + (p.abstract.length > 180 ? '...' : ''),
      keyFindings:
        p.keyFindingsSummary || `Diterbitkan pada ${p.venue} (${p.year}).`,
      researchGap:
        p.researchGapSummary ||
        (lang === 'id'
          ? 'Peluang replikasi lintas dataset terbuka dan pengujian skala produksi.'
          : 'Opportunity for cross-dataset replication and production-scale benchmarking.'),
    }));

    const contextDigest = papers
      .map(
        (p, i) =>
          `[${i + 1}] "${p.title}" (${p.year}, ${p.venue}, DOI: ${p.doi || 'N/A'}): ${p.abstract.slice(0, 420)}`,
      )
      .join('\n\n');

    const aiSynthesis = await runWorkersAiText(
      env.AI,
      reasoningModel,
      lang === 'id'
        ? 'Anda adalah asisten profesor riset akademik di VZ Journal. Tulis sintesis tinjauan pustaka 2 paragraf yang padat, objektif, dan selalu menyertakan nomor sitasi [1], [2], dst. Jangan pernah mengarang DOI baru di luar konteks.'
        : 'You are a scholarly research synthesis assistant at VZ Journal. Write a concise, objective 2-paragraph literature synthesis strictly grounded in citation indices [1], [2], etc. Never fabricate DOIs.',
      contextDigest,
    );

    const fallbackSynthesis =
      lang === 'id'
        ? `Berdasarkan pemetaan komparatif atas ${papers.length} publikasi terpilih (${papers.map((_, i) => `[${i + 1}]`).join(', ')}), literatur menunjukkan konvergensi kuat pada kebutuhan efisiensi arsitektur modern, validasi empiris terukur, serta keterbukaan metadata DOI. Perbandingan kolom metodologi dan celah riset mengindikasikan peluang kontribusi baru pada penggabungan evaluasi skala produksi dengan dataset terbuka yang dapat direproduksi.`
        : `Across the ${papers.length} selected publications (${papers.map((_, i) => `[${i + 1}]`).join(', ')}), the literature demonstrates strong convergence around reproducible empirical benchmarks, architectural efficiency, and open DOI metadata fidelity. Comparing the methodology and research gap columns highlights clear opportunities for cross-domain replication with open datasets.`;

    return NextResponse.json({
      ok: true,
      mode: 'matrix',
      poweredByWorkersAi: Boolean(aiSynthesis),
      rows,
      synthesis: aiSynthesis ?? fallbackSynthesis,
    });
  }

  // --- MODE 2: AI Pre-Submission Manuscript Readiness Checker ---
  if (mode === 'precheck') {
    const title = String(body.title ?? '').trim();
    const abstractText = String(body.abstract ?? '').trim();
    const referencesText = String(body.references ?? '').trim();

    if (!title || !abstractText) {
      return NextResponse.json(
        { ok: false, error: 'Manuscript title and abstract are required' },
        { status: 400 },
      );
    }

    const baseReport = buildDeterministicPrecheck(title, abstractText, referencesText, lang);
    const aiEditorialNote = await runWorkersAiText(
      env.AI,
      fastModel,
      lang === 'id'
        ? 'Anda adalah Editor-in-Chief jurnal ilmiah. Berikan 3 poin saran perbaikan singkat dan konstruktif untuk meningkatkan peluang lolos peer-review dari judul dan abstrak berikut.'
        : 'You are an academic journal Editor-in-Chief. Provide 3 concise, constructive bullet points to strengthen peer-review readiness for the following title and abstract.',
      `Title: ${title}\n\nAbstract: ${abstractText}`,
    );

    return NextResponse.json({
      ok: true,
      mode: 'precheck',
      poweredByWorkersAi: Boolean(aiEditorialNote),
      report: baseReport,
      aiEditorialNote,
    });
  }

  // --- MODE 3: AI Research Overview / Paper Q&A ---
  const question = String(body.question ?? '').trim();
  const contextText = String(body.context ?? '').trim();
  const aiAnswer = await runWorkersAiText(
    env.AI,
    fastModel,
    lang === 'id'
      ? 'Anda adalah asisten riset ilmiah VZ Journal. Jawab pertanyaan peneliti secara akurat berdasarkan konteks abstrak jurnal yang diberikan dengan mengutip sumber [1], [2].'
      : 'You are the VZ Journal scholarly copilot. Answer the researcher question accurately grounded in the provided paper abstracts using [1], [2] citations.',
    `Context:\n${contextText}\n\nQuestion: ${question}`,
  );

  return NextResponse.json({
    ok: true,
    mode: 'qa',
    poweredByWorkersAi: Boolean(aiAnswer),
    answer:
      aiAnswer ??
      (lang === 'id'
        ? 'Ringkasan terjangkar metadata: Makalah terkait menyoroti metodologi empiris terverifikasi dan menyediakan pengenal DOI permanen untuk penelusuran teks lengkap maupun matriks tinjauan pustaka.'
        : 'Metadata-grounded summary: The selected works highlight verified empirical methods and persistent DOI identifiers ready for full-text inspection and literature matrix synthesis.'),
  });
}
