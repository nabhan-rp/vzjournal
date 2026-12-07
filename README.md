# VZ Journal (`vzjournal`)

> **Hybrid Serverless Academic Publishing, Open DOI Discovery & AI Research Studio** for the **`vz.gay`** ecosystem — combining a **100% Serverless Edge Portal (`vinext` + D1 + Workers AI)** at `journal.vz.gay` / `jurnal.vz.gay` with a **Scale-to-Zero Open Journal Systems (OJS 3.6.0.0 + FrankenPHP)** editorial engine at `ojs.journal.vz.gay` / `ojs.jurnal.vz.gay` backed by **Cloudflare Hyperdrive + MySQL**, **R2**, **KV**, and **Queues**.

---

## Why "Hybrid Serverless"?

| Layer | Runtime / Storage | Serverless Model |
| :--- | :--- | :--- |
| **Main Discovery Portal (`journal.vz.gay` & `jurnal.vz.gay`)** | `vinext` (Vite + Next.js App Router on Cloudflare Workers V8) + **Cloudflare D1 (`JOURNAL_PORTAL_DB`)** | **100% Pure Serverless** (0 ms cold start, stays online independently even if external MySQL is under maintenance) |
| **OJS 3.6 Editorial Compute (`ojs.journal.vz.gay`)** | **Cloudflare Containers** (`FrankenPHP` + PHP 8.3 Alpine, `basic` 1 GiB RAM) + Guest Edge HTML Cache | **100% Scale-to-Zero** (`CONTAINER_SLEEP_AFTER_SECONDS=120`; readers & Google Scholar crawlers are served from Edge Cache without waking PHP) |
| **Manuscripts, PDFs & Covers** | **Cloudflare R2 (`JOURNAL_R2`)** via custom `vzr2://` PHP Stream Wrapper & Zero-Credential `ResourceGateway` | **100% Serverless Object Storage** (`public/*` served straight at the edge with HTTP `Range` support; `private/*` isolated for blind peer review) |
| **Sessions, Cache & Background Jobs** | **Cloudflare KV (`JOURNAL_KV`)** + **Cloudflare Queues (`JOURNAL_QUEUE`)** + Smart Cron (`*/5 * * * *`) | **100% Serverless** (Smart Cron queries MySQL `jobs` count via `HYPERDRIVE_FRESH` and skips waking the container when 0 jobs exist) |
| **AI Literature Synthesis & IMRaD Audit** | **Cloudflare Workers AI (`AI`)** (`llama-3.1-8b-instruct-fast` & `llama-3.3-70b-instruct-fp8-fast`) | **100% Serverless Edge AI** |
| **OJS Relational Database** | **MySQL (Arenhost cPanel WHM / or Serverless MySQL)** accelerated via **Cloudflare Hyperdrive** | **Hybrid Relational Layer** — preserves **100% zero-patch compatibility** with OJS 3.6 core SQL, migrations, Crossref DOI, OAI-PMH, and third-party PKP plugins |

---

## Multi-Subdomain Topology (1 Monorepo · 1 Unified Worker)

Configured in [`wrangler.jsonc`](./wrangler.jsonc) and [`cloudflare/worker-journal.ts`](./cloudflare/worker-journal.ts):

- **`https://journal.vz.gay`** *(Canonical Portal)* & **`https://jurnal.vz.gay`** *(Indonesian Alias)* — Main VZ Journal Portal & AI Research Studio:
  1. **Flagship Journals Showcase:** Live OJS journal catalog & metrics via Cloudflare Hyperdrive (`mysql2` with `disableEval: true`).
  2. **Federated Open DOI Explorer:** Unified search across internal VZ OJS journals, **Crossref Polite Pool**, and **OpenAlex**, plus instant `10.xxxx/...` Direct DOI Resolution & Workers AI Research Overview.
  3. **AI Literature Matrix Studio (`/matrix`):** Side-by-side synthesis of 2–6 papers into structured *Methodology · Key Findings · Research Gap* tables with CSV & Markdown export.
  4. **AI Pre-Submission Manuscript Checker (`/precheck`):** Evaluates author titles, abstracts, and reference DOI hygiene against **IMRaD** standards prior to OJS submission.
  5. **Call for Papers & Special Issues Hub (`/cfp`):** Live deadline countdowns, Diamond Open Access (`IDR 0 APC`) badges, and 1-click manuscript drafting in **VZ Desk (`desk.vz.gay`)**.
  6. **Focus Reader, Audio Abstract, 3D Issue Flipbook, Citation Graph & CSV Dataset Inspector:** Built directly into every paper card.
  7. **Personal Research Shelf & Batch Bibliography Exporter (`/shelf`):** D1-synced reading shelf exporting multi-paper `.bib` (BibTeX), `.ris` (Zotero/Mendeley), APA 7th, IEEE, MLA, and Chicago bibliographies + `imy.li` shortlinks via `VZLINKS_SERVICE`.
- **`https://ojs.journal.vz.gay`** *(Canonical OJS 3.6 Engine)* & **`https://ojs.jurnal.vz.gay`** *(301 Canonical Redirect preserving path for Google Scholar citation integrity)*:
  - Styled with **`ojs/plugins/themes/vzjournal`** matching the VZ Library aesthetic (`#FAFAFA` / `#0B0D11`, `Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`) while retaining 100% of OJS `<meta name="citation_*">` Google Scholar tags and `/index/oai` OAI-PMH 2.0 endpoints.
  - Integrated with **`ojs/plugins/generic/vzAuth`** for 1-click OIDC Single Sign-On via **`accounts.vz.gay`** (and forward-compatible with **ISNU `*.isnu.me`**).

---

## Setup & Deployment Guide (Cloudflare Workers Paid + Arenhost cPanel MySQL)

### 1. Initialize OJS 3.6 Submodules & Install Dependencies

Cloudflare **Workers Builds** does **not** clone Git submodules recursively by default, so submodules must be initialized before `wrangler deploy` packages the `Dockerfile`:

- **Automatic (Both Local & Workers Builds):** Use `npm run cf:build` (or `npm run cf:deploy`), which runs [`scripts/prepare-ojs.mjs`](./scripts/prepare-ojs.mjs) to fetch the 19 public OJS 3.6 submodules only when `ojs/lib/pkp` is missing, then compiles the `vinext` portal.
- **In Cloudflare Dashboard → Workers & Pages → `vzjournal` → Settings → Builds:**
  - **Build command:** `npm run cf:build`
  - **Deploy command:** `npx wrangler deploy`
- **Local Manual Setup:**

```bash
npm install
npm run ojs:submodules   # Only needed once on your local machine before running Docker/deploy
```

### 2. Enable Remote MySQL on Arenhost cPanel (`wonderplace` WHM Account)

1. Open **cPanel &rarr; Databases &rarr; MySQL® Databases**:
   - Create database (e.g. `wonderpl_vzjournal`) and dedicated user (e.g. `wonderpl_ojs`) with `ALL PRIVILEGES`.
2. Open **cPanel &rarr; Databases &rarr; Remote MySQL®**:
   - Allow Cloudflare Hyperdrive / Container egress (`%` with strong password + SSL enabled, or allowlist Cloudflare IP ranges in WHM firewall if port `3306` is restricted).

### 3. Provision Cloudflare Workers Paid Resources

```bash
# 1. Create D1 database for the Portal Studio
npx wrangler d1 create vzjournal-portal-db --location=apac

# 2. Create R2 bucket & KV namespace
npx wrangler r2 bucket create vzjournal-assets
npx wrangler kv namespace create JOURNAL_KV

# 3. Create Queue for asynchronous OJS background jobs
npx wrangler queues create vzjournal-jobs

# 4. Create Dual Hyperdrive bindings (Cached Reads + Fresh Cron/Status Reads)
npx wrangler hyperdrive create vzjournal-mysql \
  --connection-string="mysql://wonderpl_ojs:YOUR_PASSWORD@YOUR_ARENHOST_HOST:3306/wonderpl_vzjournal"

npx wrangler hyperdrive create vzjournal-mysql-fresh \
  --connection-string="mysql://wonderpl_ojs:YOUR_PASSWORD@YOUR_ARENHOST_HOST:3306/wonderpl_vzjournal" \
  --caching-disabled
```

Paste the returned `database_id`, `kv id`, and `hyperdrive id` values into [`wrangler.jsonc`](./wrangler.jsonc), then regenerate types:

```bash
npm run cf:types
```

### 4. Set Runtime Secrets for `OjsContainer` & SSO

```bash
npx wrangler secret put OJS_DB_HOST
npx wrangler secret put OJS_DB_NAME
npx wrangler secret put OJS_DB_USER
npx wrangler secret put OJS_DB_PASSWORD
npx wrangler secret put OJS_APP_KEY
npx wrangler secret put OJS_SALT
npx wrangler secret put OJS_API_KEY_SECRET
npx wrangler secret put AUTH0_CLIENT_SECRET
```

### 5. Local Development & Production Deploy

```bash
npm run dev        # Starts vinext + Cloudflare Vite local runtime
npm run typecheck  # Runs strict TypeScript validation
npm run build      # Compiles RSC, SSR, Client & Worker bundles
npm run cf:deploy  # Builds & deploys Worker + FrankenPHP OJS Container to Cloudflare
```

---

## Full Internal Documentation (`/docs`)

Complete step-by-step guides (from Arenhost MySQL setup to OJS 3.6 web installer, theme/SSO activation, DNS, and troubleshooting) live inside [`/docs`](./docs/README.md). These files are excluded from container builds and blocked (`404`/`403` + `noindex`) on all live subdomains so they remain repository-only.
