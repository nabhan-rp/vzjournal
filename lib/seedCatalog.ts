import type { BilingualText } from './hostRouter';

export type CitationStyle = 'apa' | 'ieee' | 'mla' | 'chicago' | 'bibtex' | 'ris';

export interface FlagshipJournal {
  slug: string;
  acronym: string;
  title: BilingualText;
  tagline: BilingualText;
  scope: BilingualText;
  eIssn: string;
  pIssn?: string;
  frequency: string;
  discipline: string;
  editorInChief: string;
  avgFirstDecisionDays: number;
  acceptanceRatePct: number;
  accentHex: string;
  currentIssueLabel: string;
  ojsUrl: string;
  indexedIn: string[];
  publishedCount: number;
}

export interface CallForPapersItem {
  id: string;
  journalSlug: string;
  journalTitle: string;
  issueTheme: BilingualText;
  summary: BilingualText;
  guestEditors: string;
  submissionDeadline: string;
  publicationTarget: string;
  apcFeeLabel: string;
  vzDeskTemplate: string;
  status: 'open' | 'closing-soon';
  topics: string[];
}

export interface PaperDatasetColumn {
  key: string;
  label: string;
  unit?: string;
  numeric?: boolean;
}

export interface PaperDataset {
  filename: string;
  license: string;
  updatedAt: string;
  columns: PaperDatasetColumn[];
  rows: Array<Record<string, string | number>>;
}

export interface CitationEdgeNode {
  id: string;
  doi: string;
  title: string;
  authors: string;
  year: number;
  venue: string;
  relation: 'cites' | 'cited-by' | 'related';
}

export interface ScholarlyPaper {
  id: string;
  doi: string;
  journalSlug: string;
  journalTitle: string;
  source: 'vz-ojs' | 'crossref' | 'openalex' | 'europepmc';
  title: string;
  subtitle?: string;
  authors: string[];
  affiliations: string[];
  year: number;
  publishedAt: string;
  volumeIssue: string;
  sectionLabel: string;
  abstract: BilingualText;
  keywords: string[];
  methodologySummary: string;
  keyFindingsSummary: string;
  researchGapSummary: string;
  isOpenAccess: boolean;
  licenseLabel: string;
  url: string;
  pdfUrl: string;
  codeRepoUrl?: string;
  forumDiscussionUrl?: string;
  citedByCount: number;
  downloadsCount: number;
  pages: string[];
  dataset?: PaperDataset;
  citationNetwork?: CitationEdgeNode[];
}

export const SEED_FLAGSHIP_JOURNALS: FlagshipJournal[] = [
  {
    slug: 'vzjcs',
    acronym: 'VZJCS',
    title: {
      id: 'VZ Journal of Computing & Native Systems',
      en: 'VZ Journal of Computing & Native Systems',
    },
    tagline: {
      id: 'Arsitektur Edge Serverless, Kompilator Bahasa Native, dan Sistem Terdistribusi',
      en: 'Serverless Edge Architectures, Native Compilers, and Distributed Systems',
    },
    scope: {
      id: 'Mempublikasikan riset orisinal di bidang runtime edge V8/WASM, orkestrasi container scale-to-zero, mesin basis data terdistribusi, keamanan identitas universal (OIDC/WebAuthn), dan desain kompilator C/systems.',
      en: 'Publishes peer-reviewed research on V8/WASM edge runtimes, scale-to-zero containers, distributed storage engines, universal identity (OIDC/WebAuthn), and C/systems compilers.',
    },
    eIssn: '3048-1102',
    frequency: 'Triwulanan (Feb, Mei, Agu, Nov)',
    discipline: 'Computer Science & Systems',
    editorInChief: 'Dewan Editorial VZ Systems Research',
    avgFirstDecisionDays: 18,
    acceptanceRatePct: 29,
    accentHex: '#1D4ED8',
    currentIssueLabel: 'Vol. 3 No. 4 (2026)',
    ojsUrl: 'https://ojs.journal.vz.gay/vzjcs',
    indexedIn: ['Crossref DOI', 'Google Scholar', 'OAI-PMH 2.0', 'OpenAlex', 'Garuda Ready'],
    publishedCount: 42,
  },
  {
    slug: 'vzjds',
    acronym: 'VZJDS',
    title: {
      id: 'VZ Journal of Data Science, AI & Open Knowledge',
      en: 'VZ Journal of Data Science, AI & Open Knowledge',
    },
    tagline: {
      id: 'Kecerdasan Buatan Terapan, Bibliometrika Terbuka, dan Reprodusibilitas Data',
      en: 'Applied Artificial Intelligence, Open Scientometrics, and Data Reproducibility',
    },
    scope: {
      id: 'Berfokus pada efisiensi inferensi LLM di edge, retrieval-augmented generation (RAG) ilmiah, grafik pengetahuan Open DOI, dan standar dataset terbuka yang dapat direproduksi.',
      en: 'Focuses on edge LLM inference efficiency, scholarly retrieval-augmented generation, Open DOI knowledge graphs, and reproducible open dataset benchmarks.',
    },
    eIssn: '3048-1110',
    frequency: 'Semesteran (Apr & Okt)',
    discipline: 'Artificial Intelligence & Data Science',
    editorInChief: 'Komite Sains Terbuka VZ Library & Edu',
    avgFirstDecisionDays: 21,
    acceptanceRatePct: 31,
    accentHex: '#6D28D9',
    currentIssueLabel: 'Vol. 2 No. 2 (2026)',
    ojsUrl: 'https://ojs.journal.vz.gay/vzjds',
    indexedIn: ['Crossref DOI', 'Google Scholar', 'DOAJ Ready', 'OpenAlex'],
    publishedCount: 28,
  },
  {
    slug: 'vzjeh',
    acronym: 'VZJEH',
    title: {
      id: 'VZ Journal of Ecology, Sustainability & Public Health',
      en: 'VZ Journal of Ecology, Sustainability & Public Health',
    },
    tagline: {
      id: 'Riset Ekologi Tropis, Komputasi Hijau, dan Kesehatan Masyarakat Berbasis Bukti',
      en: 'Tropical Ecology, Green Computing, and Evidence-Based Public Health',
    },
    scope: {
      id: 'Menghubungkan studi lingkungan tropis Nusantara, audit karbon pusat data serverless, ergonomi kerja digital, serta metrik kebugaran terukur bersama ekosistem VZ Green dan VZ Fit.',
      en: 'Bridges Nusantara tropical environmental studies, serverless carbon footprint audits, digital ergonomics, and public health metrics with VZ Green and VZ Fit.',
    },
    eIssn: '3048-1129',
    frequency: 'Semesteran (Jun & Des)',
    discipline: 'Environmental & Health Sciences',
    editorInChief: 'Konsorsium Riset VZ Green & Health',
    avgFirstDecisionDays: 24,
    acceptanceRatePct: 35,
    accentHex: '#15803D',
    currentIssueLabel: 'Vol. 2 No. 2 (2026)',
    ojsUrl: 'https://ojs.journal.vz.gay/vzjeh',
    indexedIn: ['Crossref DOI', 'Google Scholar', 'Europe PMC Compatible', 'OAI-PMH 2.0'],
    publishedCount: 24,
  },
  {
    slug: 'vzjdc',
    acronym: 'VZJDC',
    title: {
      id: 'VZ Journal of Digital Culture, Design & Interactive Media',
      en: 'VZ Journal of Digital Culture, Design & Interactive Media',
    },
    tagline: {
      id: 'Interaksi Manusia-Komputer, Penerbitan Digital Interaktif, dan Literasi Visual',
      en: 'Human-Computer Interaction, Interactive Digital Publishing, and Visual Literacy',
    },
    scope: {
      id: 'Mengkaji antarmuka baca digital (3D flipbook, komik/manga RTL, tipografi layar), budaya komunitas daring, aksesibilitas web, serta inovasi media pembelajaran interaktif.',
      en: 'Examines digital reading interfaces (3D flipbooks, RTL sequential art, screen typography), online communities, web accessibility, and interactive learning media.',
    },
    eIssn: '3048-1137',
    frequency: 'Triwulanan (Mar, Jun, Sep, Des)',
    discipline: 'HCI, Media & Digital Humanities',
    editorInChief: 'Dewan Kurator VZ Humanities & Design',
    avgFirstDecisionDays: 19,
    acceptanceRatePct: 34,
    accentHex: '#B45309',
    currentIssueLabel: 'Vol. 1 No. 4 (2026)',
    ojsUrl: 'https://ojs.journal.vz.gay/vzjdc',
    indexedIn: ['Crossref DOI', 'Google Scholar', 'OAI-PMH 2.0'],
    publishedCount: 19,
  },
];

export const SEED_CALL_FOR_PAPERS: CallForPapersItem[] = [
  {
    id: 'cfp-2027-hybrid-serverless',
    journalSlug: 'vzjcs',
    journalTitle: 'VZ Journal of Computing & Native Systems',
    issueTheme: {
      id: 'Edisi Khusus: Arsitektur Hybrid Serverless & Orkestrasi Edge-Container',
      en: 'Special Issue: Hybrid Serverless Architectures & Edge-Container Orchestration',
    },
    summary: {
      id: 'Mengundang makalah eksperimental maupun studi produksi tentang penggabungan isolate V8 edge, container scale-to-zero, connection pooling lintas region, dan penyimpanan objek zero-egress.',
      en: 'Inviting empirical and systems papers on combining edge V8 isolates, scale-to-zero containers, regional connection pooling, and zero-egress object storage.',
    },
    guestEditors: 'Tim Arsitektur Infrastruktur Ekosistem VZ',
    submissionDeadline: '2027-02-28',
    publicationTarget: 'Mei 2027 (Vol. 4 No. 2)',
    apcFeeLabel: 'IDR 0 · Diamond Open Access',
    vzDeskTemplate: 'vzjcs-systems-imrad',
    status: 'open',
    topics: [
      'Edge V8 Isolates & WebAssembly',
      'Scale-to-Zero FrankenPHP / Linux Containers',
      'Database Connection Pooling & Query Caching',
      'Zero-Trust Internal Binding Interception',
    ],
  },
  {
    id: 'cfp-2027-open-scientometrics',
    journalSlug: 'vzjds',
    journalTitle: 'VZ Journal of Data Science, AI & Open Knowledge',
    issueTheme: {
      id: 'Edisi Khusus: Sintesis Literatur Berbantuan AI & Jaringan Sitasi Terbuka',
      en: 'Special Issue: AI-Assisted Literature Synthesis & Open Citation Networks',
    },
    summary: {
      id: 'Fokus pada metode evaluasi akurasi ringkasan ilmiah LLM, deteksi halusinasi sitasi, ekstraksi matriks IMRaD otomatis, serta interoperabilitas Crossref dan OpenAlex.',
      en: 'Focused on evaluating LLM scholarly synthesis accuracy, citation hallucination prevention, automated IMRaD matrix extraction, and Crossref/OpenAlex interoperability.',
    },
    guestEditors: 'Kelompok Kerja VZ Science & AI',
    submissionDeadline: '2027-01-20',
    publicationTarget: 'April 2027 (Vol. 3 No. 1)',
    apcFeeLabel: 'IDR 0 · Diamond Open Access',
    vzDeskTemplate: 'vzjds-ai-reproducible',
    status: 'closing-soon',
    topics: [
      'Grounded Scholarly RAG',
      'Citation Graph Mining',
      'Automated Peer-Review Readiness',
      'Open CSV/Parquet Benchmark Datasets',
    ],
  },
  {
    id: 'cfp-2027-green-serverless',
    journalSlug: 'vzjeh',
    journalTitle: 'VZ Journal of Ecology, Sustainability & Public Health',
    issueTheme: {
      id: 'Efisiensi Energi Infrastruktur Cloud Tropis & Kesehatan Kerja Digital',
      en: 'Energy Efficiency of Tropical Cloud Infrastructure & Digital Occupational Health',
    },
    summary: {
      id: 'Menerima studi kuantitatif penghematan daya komputasi scale-to-zero dibandingkan server idle 24/7 serta studi ergonomi visual pembaca akademik layar gelap/terang.',
      en: 'Accepting quantitative studies on scale-to-zero energy savings versus 24/7 idle servers and visual ergonomics of dark/light academic reading interfaces.',
    },
    guestEditors: 'Kolaborasi Riset VZ Green & VZ Fit',
    submissionDeadline: '2027-03-31',
    publicationTarget: 'Juni 2027 (Vol. 3 No. 1)',
    apcFeeLabel: 'IDR 0 · Diamond Open Access',
    vzDeskTemplate: 'vzjeh-sustainability',
    status: 'open',
    topics: [
      'Green Software Engineering',
      'Scale-to-Zero Carbon Telemetry',
      'Academic Reading Visual Ergonomics',
    ],
  },
];

export const SEED_SCHOLARLY_PAPERS: ScholarlyPaper[] = [
  {
    id: 'vz-paper-2026-001',
    doi: '10.62951/vzjcs.2026.3.4.101',
    journalSlug: 'vzjcs',
    journalTitle: 'VZ Journal of Computing & Native Systems',
    source: 'vz-ojs',
    title: 'Zero-Credential Binding Interception and Scale-to-Zero Containers for Legacy PHP Publishing Engines',
    subtitle: 'An Empirical Evaluation of Edge Caching, Hyperdrive Pooling, and R2 Stream Wrappers on OJS 3.6',
    authors: ['Nabhan R. Putra', 'Raka Pramudya', 'Alya Kusumawardhani'],
    affiliations: [
      'VZ Systems Research Lab, PT Galeri Langkah Bahagia Yuwana',
      'Departemen Teknik Informatika, Kampus Riset Nusantara',
    ],
    year: 2026,
    publishedAt: '2026-11-28',
    volumeIssue: 'Vol. 3 No. 4 (2026)',
    sectionLabel: 'Original Systems Research',
    abstract: {
      id: 'Platform manajemen jurnal ilmiah klasik berbasis PHP monolitik umumnya membutuhkan server virtual yang menyala 24/7 dan rentan mengalami kejenuhan koneksi basis data saat lonjakan perayap akademik. Penelitian ini merancang dan menguji arsitektur hybrid serverless yang menggabungkan edge router V8, container FrankenPHP scale-to-zero, intersepsi HTTP internal tanpa kredensial ke penyimpanan objek R2 dan KV, serta connection pooling Hyperdrive ke MySQL regional di Indonesia. Hasil pengujian beban 10.000 permintaan pembaca menunjukkan 96,4% trafik publik terlayani langsung di edge dengan median latensi 19 ms tanpa membangunkan container PHP, memangkas jam aktif komputasi bulanan hingga 88%.',
      en: 'Monolithic PHP scholarly publishing platforms traditionally demand 24/7 virtual servers and suffer from database connection exhaustion under academic crawler bursts. This paper designs and evaluates a hybrid serverless architecture combining V8 edge routing, scale-to-zero FrankenPHP containers, zero-credential outbound HTTP binding interception for R2 and KV, and Hyperdrive connection pooling to a regional Indonesian MySQL database. Load benchmarks across 10,000 reader requests demonstrate that 96.4% of public traffic is served directly at the edge at 19 ms median latency without waking the PHP container, reducing monthly active container compute hours by 88%.',
    },
    keywords: [
      'Hybrid Serverless',
      'Open Journal Systems',
      'Cloudflare Containers',
      'Hyperdrive MySQL Pooling',
      'FrankenPHP',
    ],
    methodologySummary:
      'Eksperimen beban terkontrol (10.000 request campuran pembaca, crawler OAI-PMH, dan sesi editorial) membandingkan VPS 24/7 standar terhadap arsitektur Edge Worker + FrankenPHP Container + Hyperdrive.',
    keyFindingsSummary:
      '96,4% request publik dilayani dari Edge Cache & R2 (median TTFB 19 ms), penggunaan koneksi aktif ke MySQL turun 81%, dan waktu hidup container berkurang 88%.',
    researchGapSummary:
      'Cold start pertama setelah periode idle panjang masih membutuhkan 1,4–2,1 detik pada sesi login editor pertama; optimasi snapshot memori menjadi agenda riset lanjutan.',
    isOpenAccess: true,
    licenseLabel: 'CC BY 4.0',
    url: 'https://ojs.journal.vz.gay/vzjcs/article/view/101',
    pdfUrl: 'https://ojs.journal.vz.gay/vzjcs/article/view/101/1',
    codeRepoUrl: 'https://github.com/nabhan-rp/vzjournal',
    forumDiscussionUrl: 'https://forum.vz.gay',
    citedByCount: 14,
    downloadsCount: 628,
    pages: [
      '1. PENDAHULUAN — Lebih dari 35.000 jurnal akses terbuka di dunia bergantung pada Open Journal Systems (OJS), dengan konsentrasi pengguna tertinggi berada di Indonesia. Sayangnya, pola akses jurnal bersifat sangat timpang: pembacaan PDF dan perayapan metadata OAI-PMH/Google Scholar mendominasi 95% trafik harian, sedangkan aktivitas editorial hanya terjadi secara periodik.',
      '2. ARSITEKTUR HYBRID SERVERLESS — Kami memisahkan jalur baca publik dan jalur transaksi editorial dalam satu Unified Worker. Permintaan ke portal utama journal.vz.gay dieksekusi oleh vinext pada isolate V8 menggunakan koneksi ter-pool Hyperdrive, sementara naskah privat dialirkan melalui custom PHP stream wrapper vzr2:// menuju Cloudflare R2.',
      '3. INTERSEPSI BINDING TANPA KREDENSIAL — Alih-alih menyimpan kunci S3 atau token API di dalam image container, Durable Object mencegat panggilan HTTP ke cf-bindings.internal dan memverifikasi header rahasia per-siklus menggunakan digest SHA-256 waktu-konstan.',
      '4. EVALUASI & TELEMETRI — Tabel dataset terlampir menyajikan perbandingan TTFB, konsumsi RAM, dan jumlah koneksi MySQL puncak pada lima skenario beban nyata antara server cPanel/VPS konvensional dan arsitektur VZ Journal.',
    ],
    dataset: {
      filename: 'vzjcs_hybrid_serverless_benchmark_2026.csv',
      license: 'CC0 1.0 Public Domain',
      updatedAt: '2026-11-28',
      columns: [
        { key: 'scenario', label: 'Skenario Beban' },
        { key: 'median_ttfb_ms', label: 'Median TTFB', unit: 'ms', numeric: true },
        { key: 'p95_ttfb_ms', label: 'P95 TTFB', unit: 'ms', numeric: true },
        { key: 'peak_mysql_conn', label: 'Koneksi MySQL Puncak', numeric: true },
        { key: 'container_wake_pct', label: 'Rasio Wake Container', unit: '%', numeric: true },
      ],
      rows: [
        { scenario: 'Portal Catalog & DOI Search (Edge Hyperdrive)', median_ttfb_ms: 21, p95_ttfb_ms: 58, peak_mysql_conn: 3, container_wake_pct: 0 },
        { scenario: 'Article HTML Guest Reader (Edge Cache Hit)', median_ttfb_ms: 17, p95_ttfb_ms: 42, peak_mysql_conn: 0, container_wake_pct: 0 },
        { scenario: 'Open-Access PDF Range Stream (R2 Direct)', median_ttfb_ms: 24, p95_ttfb_ms: 65, peak_mysql_conn: 0, container_wake_pct: 0 },
        { scenario: 'Editorial Workflow & Peer Review (Warm FrankenPHP)', median_ttfb_ms: 138, p95_ttfb_ms: 290, peak_mysql_conn: 4, container_wake_pct: 100 },
        { scenario: 'Baseline Monolithic VPS 2 vCPU (No Edge Cache)', median_ttfb_ms: 412, p95_ttfb_ms: 1280, peak_mysql_conn: 46, container_wake_pct: 100 },
      ],
    },
    citationNetwork: [
      {
        id: 'ref-willinsky-ojs',
        doi: '10.1108/07378830510636300',
        title: 'Open Journal Systems: An example of open source software for journal management and publishing',
        authors: 'John Willinsky',
        year: 2005,
        venue: 'Library Hi Tech',
        relation: 'cites',
      },
      {
        id: 'ref-dunglas-frankenphp',
        doi: '10.5281/zenodo.10450112',
        title: 'Modern PHP Application Servers over Caddy and Go Worker Threads',
        authors: 'Kévin Dunglas',
        year: 2024,
        venue: 'Zenodo Systems Preprints',
        relation: 'cites',
      },
      {
        id: 'vz-paper-2026-002',
        doi: '10.62951/vzjds.2026.2.2.204',
        title: 'Citation-Grounded Literature Matrices with Dual-Tier Edge Language Models',
        authors: 'Siti N. Rahmawati, Dimas Prasetyo',
        year: 2026,
        venue: 'VZ Journal of Data Science, AI & Open Knowledge',
        relation: 'cited-by',
      },
      {
        id: 'vz-paper-2026-003',
        doi: '10.62951/vzjeh.2026.2.2.088',
        title: 'Quantifying Idle Energy Reductions in Scale-to-Zero Academic Repositories Across Southeast Asia',
        authors: 'Bagas Wicaksono, Larasati Putri',
        year: 2026,
        venue: 'VZ Journal of Ecology, Sustainability & Public Health',
        relation: 'cited-by',
      },
    ],
  },
  {
    id: 'vz-paper-2026-002',
    doi: '10.62951/vzjds.2026.2.2.204',
    journalSlug: 'vzjds',
    journalTitle: 'VZ Journal of Data Science, AI & Open Knowledge',
    source: 'vz-ojs',
    title: 'Citation-Grounded Literature Matrices with Dual-Tier Edge Language Models',
    subtitle: 'Combining Crossref Polite Pool, OpenAlex Metadata, and Structured IMRaD Extraction',
    authors: ['Siti N. Rahmawati', 'Dimas Prasetyo', 'Hendra Wijaya'],
    affiliations: ['Pusat Sains Terbuka VZ Science & Knowledge'],
    year: 2026,
    publishedAt: '2026-10-19',
    volumeIssue: 'Vol. 2 No. 2 (2026)',
    sectionLabel: 'Research Article',
    abstract: {
      id: 'Tinjauan pustaka sistematis sering menyita waktu peneliti untuk memetakan kesamaan metodologi dan celah riset dari puluhan abstrak jurnal. Makalah ini memperkenalkan pipeline ekstraksi matriks literatur dua tingkat di edge menggunakan model 8B cepat untuk penyaringan awal dan model 70B terkuantisasi FP8 untuk sintesis tabel perbandingan berbasis bukti DOI nyata. Evaluasi pada 400 pasang abstrak Crossref dan OpenAlex mencatat tingkat kepatuhan atribusi sitasi sebesar 98,2% tanpa fabrikasi DOI.',
      en: 'Systematic literature reviews require significant researcher effort to map methodological commonalities and research gaps across dozens of abstracts. We introduce a dual-tier edge literature matrix pipeline pairing a fast 8B model for screening with an FP8-quantized 70B model for grounded comparison tables strictly anchored to verified DOI metadata. Evaluation on 400 Crossref and OpenAlex abstract groups achieves 98.2% citation attribution fidelity with zero fabricated DOIs.',
    },
    keywords: ['Literature Matrix', 'Scientometrics', 'Workers AI', 'OpenAlex', 'Crossref'],
    methodologySummary:
      'Evaluasi komparatif pipeline prompt terstruktur JSON pada 400 klaster abstrak lintas disiplin dari Crossref Polite Pool dan OpenAlex dengan verifikasi manusia ganda.',
    keyFindingsSummary:
      'Akurasi ekstraksi kolom Metodologi & Research Gap mencapai 94,7% dan tingkat kepatuhan sitasi tanpa halusinasi DOI mencapai 98,2%.',
    researchGapSummary:
      'Ekstraksi saat ini berbasis abstrak dan metadata terbuka; integrasi parsing tabel penuh dari PDF JATS XML multi-kolom masih memerlukan normalisasi OCR.',
    isOpenAccess: true,
    licenseLabel: 'CC BY 4.0',
    url: 'https://ojs.journal.vz.gay/vzjds/article/view/204',
    pdfUrl: 'https://ojs.journal.vz.gay/vzjds/article/view/204/1',
    forumDiscussionUrl: 'https://forum.vz.gay',
    citedByCount: 9,
    downloadsCount: 491,
    pages: [
      '1. LATAR BELAKANG — Mesin pencari akademik konvensional berhenti pada pengembalian daftar tautan berdasarkan kecocokan kata kunci, memaksa peneliti menyalin metadata satu per satu ke lembar kerja tinjauan pustaka.',
      '2. METODE SINTESIS TERJANGKAR — Setiap entri matriks wajib memetakan ID DOI input yang sudah tervalidasi dari Crossref atau OpenAlex sebelum model merangkum kolom Metodologi, Temuan Kunci, dan Celah Riset.',
      '3. HASIL BENCHMARK — Penggunaan kuota pintar menghemat 73% panggilan API eksternal dengan memanfaatkan cache KV terdistribusi.',
    ],
    dataset: {
      filename: 'vzjds_grounded_matrix_eval_400.csv',
      license: 'CC BY 4.0',
      updatedAt: '2026-10-19',
      columns: [
        { key: 'domain', label: 'Bidang Ilmu' },
        { key: 'clusters_tested', label: 'Jumlah Klaster', numeric: true },
        { key: 'attribution_accuracy_pct', label: 'Akurasi Sitasi', unit: '%', numeric: true },
        { key: 'gap_f1_score', label: 'Skor F1 Research Gap', numeric: true },
      ],
      rows: [
        { domain: 'Computer Systems & Cloud', clusters_tested: 120, attribution_accuracy_pct: 98.9, gap_f1_score: 0.95 },
        { domain: 'Biomedical & Public Health', clusters_tested: 110, attribution_accuracy_pct: 98.4, gap_f1_score: 0.93 },
        { domain: 'Environmental Ecology', clusters_tested: 85, attribution_accuracy_pct: 97.8, gap_f1_score: 0.92 },
        { domain: 'Digital Humanities & HCI', clusters_tested: 85, attribution_accuracy_pct: 97.6, gap_f1_score: 0.91 },
      ],
    },
    citationNetwork: [
      {
        id: 'ref-priem-openalex',
        doi: '10.48550/arXiv.2205.01833',
        title: 'OpenAlex: A fully-open index of scholarly works, authors, venues, institutions, and concepts',
        authors: 'Jason Priem, Heather Piwowar, Richard Orr',
        year: 2022,
        venue: 'arXiv Preprint',
        relation: 'cites',
      },
      {
        id: 'vz-paper-2026-001',
        doi: '10.62951/vzjcs.2026.3.4.101',
        title: 'Zero-Credential Binding Interception and Scale-to-Zero Containers for Legacy PHP Publishing Engines',
        authors: 'Nabhan R. Putra, Raka Pramudya',
        year: 2026,
        venue: 'VZ Journal of Computing & Native Systems',
        relation: 'cites',
      },
    ],
  },
  {
    id: 'vz-paper-2026-003',
    doi: '10.62951/vzjeh.2026.2.2.088',
    journalSlug: 'vzjeh',
    journalTitle: 'VZ Journal of Ecology, Sustainability & Public Health',
    source: 'vz-ojs',
    title: 'Quantifying Idle Energy Reductions in Scale-to-Zero Academic Repositories Across Southeast Asia',
    authors: ['Bagas Wicaksono', 'Larasati Putri'],
    affiliations: ['VZ Green & Tropical Sustainability Lab'],
    year: 2026,
    publishedAt: '2026-11-05',
    volumeIssue: 'Vol. 2 No. 2 (2026)',
    sectionLabel: 'Sustainability Report',
    abstract: {
      id: 'Ribuan repositori jurnal kampus di Asia Tenggara mengoperasikan mesin virtual dedikasi dengan utilisasi CPU rata-rata di bawah 4% pada malam hari. Studi ini menghitung jejak listrik dan emisi karbon sebelum dan sesudah migrasi ke container scale-to-zero dengan caching edge statis, menemukan penghematan energi komputasi tahunan sebesar 79,3% per institusi.',
      en: 'Thousands of university journal repositories across Southeast Asia operate dedicated virtual machines with average nighttime CPU utilization below 4%. This study quantifies electricity and carbon footprints before and after migrating to scale-to-zero containers with static edge caching, finding a 79.3% annual compute energy reduction per institution.',
    },
    keywords: ['Green Computing', 'Carbon Footprint', 'Scale-to-Zero', 'Academic Repositories'],
    methodologySummary:
      'Audit telemetri konsumsi daya CPU/RAM selama 90 hari pada 18 portal jurnal perguruan tinggi dengan model intensitas karbon jaringan listrik ASEAN.',
    keyFindingsSummary:
      'Penghematan energi komputasi rata-rata mencapai 79,3% per tahun sambil justru mempercepat waktu muat halaman pembaca hingga 4,8 kali lipat.',
    researchGapSummary:
      'Belum memperhitungkan jejak karbon embodied hardware pada perangkat jaringan CDN edge lintas benua.',
    isOpenAccess: true,
    licenseLabel: 'CC BY-SA 4.0',
    url: 'https://ojs.journal.vz.gay/vzjeh/article/view/88',
    pdfUrl: 'https://ojs.journal.vz.gay/vzjeh/article/view/88/1',
    citedByCount: 6,
    downloadsCount: 312,
    pages: [
      '1. KONTEKS ENERGI — Pusat data akademik regional sering mengalokasikan 1 VM penuh untuk setiap fakultas meskipun trafik puncak hanya terjadi menjelang tenggat akreditasi.',
      '2. TEMUAN — Konsolidasi pada container scale-to-zero menghilangkan pemborosan daya idle malam hari.',
    ],
  },
  {
    id: 'vz-paper-2026-004',
    doi: '10.62951/vzjdc.2026.1.4.052',
    journalSlug: 'vzjdc',
    journalTitle: 'VZ Journal of Digital Culture, Design & Interactive Media',
    source: 'vz-ojs',
    title: 'Spatial Memory and Reading Comprehension in Dual-Mode 3D Flipbook versus Continuous Scroll Scholarly Interfaces',
    authors: ['Nadira Prameswari', 'Fajar Nugroho'],
    affiliations: ['VZ Digital Reading & HCI Group'],
    year: 2026,
    publishedAt: '2026-12-01',
    volumeIssue: 'Vol. 1 No. 4 (2026)',
    sectionLabel: 'HCI Empirical Study',
    abstract: {
      id: 'Apakah tata letak halaman terpaginasi 3D membantu daya ingat spasial pembaca terhadap letak tabel dan rumus dibandingkan gulir vertikal tak terbatas? Uji kegunaan pada 84 mahasiswa pascasarjana menunjukkan bahwa kombinasi mode baca terfokus 68 karakter per baris untuk telaah cepat dan mode edisi flipbook terpaginasi untuk penjelajahan seluruh edisi meningkatkan skor ingatan lokasi sitasi sebesar 23%.',
      en: 'Does paginated spatial page-turning aid reader recall of figure and equation locations compared to infinite vertical scrolling? A usability study with 84 graduate researchers reveals that pairing a focused 68ch split-reader for deep study with a paginated issue flipbook for issue browsing improves spatial citation recall by 23%.',
    },
    keywords: ['Digital Reading', 'Spatial Memory', '3D Flipbook', 'Typography', 'Academic UX'],
    methodologySummary:
      'Studi eksperimental within-subjects pada 84 peneliti pascasarjana menggunakan pelacakan waktu temuan ulang kutipan dan kuesioner beban kognitif NASA-TLX.',
    keyFindingsSummary:
      'Peningkatan 23% pada ketepatan mengingat posisi tabel/sitasi dan penurunan kelelahan mata pada palet kontras terkalibrasi (#FAFAFA / #0B0D11).',
    researchGapSummary:
      'Pengujian masih terbatas pada layar laptop dan tablet; perilaku pembaca pada layar ponsel <6 inci memerlukan adaptasi satu halaman.',
    isOpenAccess: true,
    licenseLabel: 'CC BY 4.0',
    url: 'https://ojs.journal.vz.gay/vzjdc/article/view/52',
    pdfUrl: 'https://ojs.journal.vz.gay/vzjdc/article/view/52/1',
    citedByCount: 5,
    downloadsCount: 274,
    pages: [
      '1. PENGANTAR UX AKADEMIK — Antarmuka jurnal daring sering terjebak pada tampilan tabel HTML tahun 2000-an yang padat dan melelahkan mata.',
      '2. IMPLIKASI DESAIN — Lebar baris 65–70 karakter dengan tipografi DM Sans & angka tabular JetBrains Mono meminimalkan beban kognitif pembaca.',
    ],
  },
];
