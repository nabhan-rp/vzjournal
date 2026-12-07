# 03 — Deploy via Cloudflare Workers Builds (CI/CD) & Mesin Lokal

Proyek `vzjournal` menggabungkan 2 proses build dalam 1 kali deploy:
1. **Build Portal Edge (`vinext`):** Mengompilasi aplikasi Next.js App Router + Worker `cloudflare/worker-journal.ts`.
2. **Build Container OJS 3.6 ([`Dockerfile`](../Dockerfile)):** Menarik 19 Git Submodule OJS (`ojs/lib/pkp` dsb.), membangun aset JS/CSS Vue 3 OJS (`node:22-alpine`), lalu menginstal dependensi PHP Composer ke dalam image **`dunglas/frankenphp:1-php8.3-alpine`**.

---

## Opsi A — Auto-Deploy via Cloudflare Workers Builds (Direkomendasikan)

Secara bawaan, runner **Workers Builds** di Cloudflare **tidak menjalankan `--recurse-submodules`** saat meng-clone GitHub. Karena itu, proyek ini sudah dilengkapi skrip [`scripts/prepare-ojs.mjs`](../scripts/prepare-ojs.mjs) yang otomatis menarik ke-19 submodule publik OJS hanya ketika `ojs/lib/pkp/includes/bootstrap.php` belum ditemukan.

### Pengaturan Deploy Pertama Kali di Cloudflare Dashboard (`Create an app`)

1. **Siap 1-Klik Auto-Provisioning (Tanpa Perlu Buat ID D1/KV/R2/Queue Manual):**
   Pada [`wrangler.jsonc`](../wrangler.jsonc), `database_id` D1 dan `id` KV sengaja dikosongkan agar **Wrangler v4 Automatic Provisioning** otomatis membuat dan mengikat **D1 (`vzjournal-portal-db`)**, **R2 (`vzjournal-assets`)**, **KV (`JOURNAL_KV`)**, dan **Queue (`vzjournal-jobs`)** saat deploy pertama di Workers Builds! Blok `hyperdrive` dikomentari sementara hingga Anda siap memasukkan ID Hyperdrive MySQL Arenhost dari [Panduan 02](./02-cloudflare-provisioning.md).
2. Buka **Cloudflare Dashboard → Workers & Pages → Create → Import a repository** dan pilih **`nabhan-rp/vzjournal`**.
3. Pada layar **Set up your application** (scroll ke bawah di dalam kartu formulir), isi persis seperti ini:
   - **Project name:** `vzjournal`
   - **Build command:**
     ```bash
     npm run cf:build
     ```
   - **Deploy command:**
     ```bash
     npx wrangler deploy
     ```
   - *(Jika membuka **Advanced settings**: biarkan **Root directory** `/` dan **Production branch** `main`).*
4. Klik tombol biru **Deploy** — Portal `journal.vz.gay` / `jurnal.vz.gay` serta container `ojs.journal.vz.gay` akan langsung ter-build dan ter-provision!
5. Setelah deploy pertama sukses dan database MySQL Arenhost siap, buat konfigurasi Hyperdrive lalu uncomment blok `"hyperdrive"` di `wrangler.jsonc` dan masukkan runtime secrets melalui **Settings → Variables and Secrets** di Dashboard atau `npx wrangler secret put ...` sesuai [Panduan 02](./02-cloudflare-provisioning.md).
6. Pastikan **Non-production branch** tidak memakai `wrangler deploy` ke Worker produksi yang sama.

> **Catatan Build Pertama:** Deploy pertama kali akan memakan waktu beberapa menit karena Cloudflare membangun image container multi-stage OJS 3.6 + Composer + FrankenPHP dan mendorongnya ke registry internal Cloudflare Containers. Deploy berikutnya akan jauh lebih cepat karena layer cache Docker.

---

## Opsi B — Deploy Manual dari Mesin Lokal

### Prasyarat Lokal
- **Node.js 22+** (`v26.13.0` sudah terpasang di environment Anda)
- **Docker Engine / Docker Desktop** berjalan aktif (diperlukan oleh `wrangler deploy` saat `containers[].image` menunjuk ke `./Dockerfile`)
- **Git** dengan akses internet untuk menarik submodule OJS

### Langkah Lokal

```bash
# 1. Install dependensi root (vinext, vite, wrangler, mysql2)
npm install

# 2. (Opsional) Salin .env.example ke .dev.vars untuk uji lokal
cp .env.example .dev.vars

# 3. Verifikasi tipe & build lokal
npm run typecheck
npm run cf:build

# 4. Jalankan server development lokal Portal (http://localhost:5173)
npm run dev

# 5. Deploy penuh Worker + Build & Push OJS Container ke Cloudflare
npm run cf:deploy
```

---

## Uji Coba Build Tanpa Men-deploy (`--dry-run`)

Untuk memverifikasi hasil bundel Worker + aset tanpa menyentuh produksi Cloudflare:

```bash
npm run cf:dry-run
```
