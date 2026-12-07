-- ============================================================================
-- VZ Journal Portal D1 Schema (`JOURNAL_PORTAL_DB`)
-- Pure Serverless Edge Database powering journal.vz.gay & jurnal.vz.gay
-- interactive studio features (independent from OJS MySQL uptime).
-- ============================================================================

CREATE TABLE IF NOT EXISTS portal_journals (
  slug TEXT PRIMARY KEY,
  acronym TEXT NOT NULL,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL,
  tagline_id TEXT NOT NULL,
  tagline_en TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  scope_en TEXT NOT NULL,
  e_issn TEXT NOT NULL,
  p_issn TEXT DEFAULT '',
  frequency TEXT NOT NULL,
  discipline TEXT NOT NULL,
  editor_in_chief TEXT NOT NULL,
  avg_first_decision_days INTEGER NOT NULL DEFAULT 21,
  acceptance_rate_pct INTEGER NOT NULL DEFAULT 32,
  accent_hex TEXT NOT NULL DEFAULT '#1D4ED8',
  current_issue_label TEXT NOT NULL,
  ojs_path TEXT NOT NULL,
  indexed_in_json TEXT NOT NULL DEFAULT '["Crossref DOI","Google Scholar","OAI-PMH","Garuda Ready"]',
  featured INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS portal_cfp (
  id TEXT PRIMARY KEY,
  journal_slug TEXT NOT NULL,
  journal_title TEXT NOT NULL,
  issue_theme_id TEXT NOT NULL,
  issue_theme_en TEXT NOT NULL,
  summary_id TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  guest_editors TEXT NOT NULL,
  submission_deadline TEXT NOT NULL,
  publication_target TEXT NOT NULL,
  apc_fee_label TEXT NOT NULL DEFAULT 'IDR 0 (Diamond Open Access)',
  vz_desk_template TEXT NOT NULL DEFAULT 'imrad-journal-v2',
  status TEXT NOT NULL DEFAULT 'open',
  topics_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS portal_preprints (
  id TEXT PRIMARY KEY,
  doi_or_handle TEXT NOT NULL,
  journal_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  authors_json TEXT NOT NULL,
  affiliations_json TEXT NOT NULL DEFAULT '[]',
  abstract_id TEXT NOT NULL,
  abstract_en TEXT NOT NULL,
  keywords_json TEXT NOT NULL DEFAULT '[]',
  year INTEGER NOT NULL,
  published_at TEXT NOT NULL,
  section_label TEXT NOT NULL DEFAULT 'Original Research',
  open_access INTEGER NOT NULL DEFAULT 1,
  license_url TEXT NOT NULL DEFAULT 'https://creativecommons.org/licenses/by/4.0/',
  pdf_url TEXT DEFAULT '',
  code_repo_url TEXT DEFAULT '',
  forum_discussion_url TEXT DEFAULT 'https://forum.vz.gay',
  dataset_json TEXT DEFAULT NULL,
  references_json TEXT NOT NULL DEFAULT '[]',
  cited_by_count INTEGER NOT NULL DEFAULT 0,
  downloads_count INTEGER NOT NULL DEFAULT 0,
  pages_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS portal_shelf_items (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  collection_name TEXT NOT NULL DEFAULT 'Riset Utama',
  paper_id TEXT NOT NULL,
  doi TEXT DEFAULT '',
  title TEXT NOT NULL,
  authors TEXT NOT NULL,
  venue TEXT NOT NULL,
  year INTEGER NOT NULL,
  url TEXT NOT NULL,
  pdf_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  saved_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_portal_shelf_owner ON portal_shelf_items(owner_key, saved_at DESC);

CREATE TABLE IF NOT EXISTS portal_ai_matrices (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  topic_title TEXT NOT NULL,
  papers_json TEXT NOT NULL,
  matrix_rows_json TEXT NOT NULL,
  synthesis_summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
