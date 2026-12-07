# Dokumentasi Internal Instalasi & Operasional `vzjournal`

> **Catatan Keamanan & Publikasi:** Direktori `/docs` ini bersifat **internal repository documentation** (hanya untuk dibaca di GitHub / lokal). Path `/docs` dan `/docs/*` secara eksplisit diblokir dari build image container ([`.dockerignore`](../.dockerignore)), diblokir di edge Worker ([`cloudflare/worker-journal.ts`](../cloudflare/worker-journal.ts)), diblokir di middleware portal ([`middleware.ts`](../middleware.ts)), serta dilarang di [`app/robots.ts`](../app/robots.ts) (`Disallow: /docs`) agar tidak pernah ter-publish ataupun terindeks oleh mesin pencari.

---

## Ringkasan Arsitektur Hybrid Serverless

Monorepo **`vzjournal`** menjalankan **4 hostname** dalam **1 Unified Cloudflare Worker** (`vzjournal`):

| Domain | Peran | Runtime & Data |
| :--- | :--- | :--- |
| **`journal.vz.gay`** | Portal Utama, Pencarian Open DOI, AI Literature Matrix, Pre-Check IMRaD, CFP, & Shelf | **100% Serverless** (`vinext` di Cloudflare Workers V8 + Cloudflare D1 `JOURNAL_PORTAL_DB` + Workers AI + Hyperdrive Read) |
| **`jurnal.vz.gay`** | Alias Resmi Bahasa Indonesia untuk Portal Utama | Worker & Portal yang sama (`role: portal-alias`) |
| **`ojs.journal.vz.gay`** | Mesin Editorial & Penerbitan Peer-Review **OJS 3.6.0.0** | **Scale-to-Zero** Cloudflare Container (`FrankenPHP PHP 8.3`) + Guest HTML Edge Cache + R2 `JOURNAL_R2` + KV `JOURNAL_KV` + MySQL via Hyperdrive |
| **`ojs.jurnal.vz.gay`** | Alias Domain Mesin OJS | `301 Permanent Redirect` otomatis ke `ojs.journal.vz.gay` (menjaga path & query agar indexing Google Scholar / Crossref DOI tidak terpecah) |

---

## Urutan Panduan Instalasi Lengkap

Ikuti kelima dokumen berikut secara berurutan dari nol sampai produksi:

1. **[01. Persiapan Database MySQL di cPanel Arenhost (dan Opsi Migrasi Pure Serverless)](./01-arenhost-mysql-setup.md)**
   - Membuat database & user MySQL di cPanel akun `wonderplace` (WHM Arenhost Indonesia).
   - Mengaktifkan Remote MySQL (`port 3306`) & mengecek firewall/TLS agar Cloudflare Hyperdrive dapat terhubung.
2. **[02. Provisioning Resource Cloudflare Workers Paid](./02-cloudflare-provisioning.md)**
   - Membuat D1 (`JOURNAL_PORTAL_DB`), R2 (`JOURNAL_R2`), KV (`JOURNAL_KV`), Queues (`JOURNAL_QUEUE`), dan Dual Hyperdrive (`HYPERDRIVE` + `HYPERDRIVE_FRESH`).
   - Memperbarui ID resource di `wrangler.jsonc`, menjalankan migrasi D1, dan menyetel seluruh runtime secrets (`wrangler secret put`).
3. **[03. Deploy via Cloudflare Workers Builds (CI/CD) & Mesin Lokal](./03-deploy-workers-builds-and-local.md)**
   - Menghubungkan repo GitHub `nabhan-rp/vzjournal` ke Workers Builds.
   - Penjelasan penanganan otomatis 19 Git Submodule OJS (`scripts/prepare-ojs.mjs`) dan multi-stage `Dockerfile`.
   - Cara menjalankan dan men-deploy dari mesin lokal dengan Docker.
4. **[04. Instalasi Awal OJS 3.6, Aktivasi Tema `vzjournal`, & SSO `vzAuth`](./04-ojs-installation-and-plugins.md)**
   - Alur aman instalasi pertama OJS (`OJS_INSTALLED=Off` → jalankan web installer → ubah ke `OJS_INSTALLED=On`).
   - Mengaktifkan tema modern **VZ Journal Modern Theme** (`vzjournal`) dan plugin SSO **`vzAuth`** (`accounts.vz.gay` / siap untuk `*.isnu.me`).
   - Membuat jurnal flagship (`vzjcs`, `vzjds`, `vzjeh`, `vzjdc`) agar tersinkron ke Portal `journal.vz.gay`.
5. **[05. Pengaturan DNS, Verifikasi Google Scholar/OAI-PMH, & Troubleshooting](./05-dns-routing-and-troubleshooting.md)**
   - Pengaturan DNS Proxied (Orange Cloud) untuk ke-4 subdomain di Cloudflare.
   - Uji Smart Cron, R2 Range PDF Streaming, Open DOI, dan perbaikan cepat error umum.
