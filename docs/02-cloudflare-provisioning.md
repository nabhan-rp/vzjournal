# 02 — Provisioning Resource Cloudflare Workers Paid

Pastikan akun Cloudflare Anda sudah berada di paket **Workers Paid (\$5/bulan)** agar **Cloudflare Containers**, **Hyperdrive**, **Queues**, **D1**, **R2**, dan **Workers AI** aktif.

> **Lokasi Kerja:** Jalankan seluruh perintah di bawah ini dari direktori root monorepo (`ojs-serverless/` atau `vzjournal/`).

---

## Langkah 1 — Login Wrangler CLI & Install Dependensi

```bash
npm install
npx wrangler login
npx wrangler whoami
```

---

## Langkah 2 — Buat Seluruh Resource Cloudflare

### 1. Cloudflare D1 (`JOURNAL_PORTAL_DB`)
Menyimpan data portal `journal.vz.gay` (katalog jurnal unggulan, papan Call for Papers, dan Rak Riset pengguna):

```bash
npx wrangler d1 create vzjournal-portal-db --location=apac
```

Salin nilai `database_id` yang tampil di terminal.

### 2. Cloudflare R2 (`JOURNAL_R2`)
Menyimpan file publik (`public/*`: cover jurnal, aset tema) dan file privat OJS (`private/*`: naskah blind peer-review & PDF galley):

```bash
npx wrangler r2 bucket create vzjournal-assets
```

### 3. Cloudflare KV (`JOURNAL_KV`)
Menyimpan session PHP OJS (`OJSSID` via `KvSessionHandler`) agar editor/penulis tidak ter-logout saat container tidur, serta cache pencarian Open DOI:

```bash
npx wrangler kv namespace create JOURNAL_KV
```

Salin nilai `id` KV namespace yang tampil di terminal.

### 4. Cloudflare Queues (`JOURNAL_QUEUE`)
Untuk antrean background job OJS dan pembuatan shortlink `imy.li` asinkron:

```bash
npx wrangler queues create vzjournal-jobs
```

### 5. Dual Cloudflare Hyperdrive (`HYPERDRIVE` & `HYPERDRIVE_FRESH`)
Gunakan detail koneksi MySQL cPanel Arenhost dari [Panduan 01](./01-arenhost-mysql-setup.md):

```bash
# 1. Binding HYPERDRIVE (Query Caching aktif 60s — untuk baca katalog/artikel cepat di Portal)
npx wrangler hyperdrive create vzjournal-mysql \
  --connection-string="mysql://wonderpl_ojs:PASSWORD_ANDA@HOST_ARENHOST:3306/wonderpl_vzjournal"

# 2. Binding HYPERDRIVE_FRESH (Tanpa Query Caching — untuk Smart Cron cek tabel `jobs` akurat)
npx wrangler hyperdrive create vzjournal-mysql-fresh \
  --connection-string="mysql://wonderpl_ojs:PASSWORD_ANDA@HOST_ARENHOST:3306/wonderpl_vzjournal" \
  --caching-disabled
```

Salin kedua nilai `id` Hyperdrive yang dihasilkan.

---

## Langkah 3 — Perbarui ID di `wrangler.jsonc`

Buka [`wrangler.jsonc`](../wrangler.jsonc) dan ganti ID placeholder berikut dengan ID asli milik akun Cloudflare Anda:

1. `hyperdrive[0].id` → ID `vzjournal-mysql`
2. `hyperdrive[1].id` → ID `vzjournal-mysql-fresh`
3. `d1_databases[0].database_id` → UUID `vzjournal-portal-db`
4. `kv_namespaces[0].id` → ID `JOURNAL_KV`

Setelah itu, jalankan sinkronisasi tipe & terapkan skema D1 portal ke remote Cloudflare:

```bash
npm run cf:types
npx wrangler d1 migrations apply JOURNAL_PORTAL_DB --remote
```

*(Catatan: [`lib/portalD1Repo.ts`](../lib/portalD1Repo.ts) juga memiliki fallback Auto-DDL pada request pertama, namun menjalankan `wrangler d1 migrations apply --remote` memastikan tabel & seed awal langsung siap sebelum trafik masuk).*

---

## Langkah 4 — Set Runtime Secrets (`wrangler secret put`)

Jangan pernah menaruh password atau API key di dalam `wrangler.jsonc` atau kode sumber. Daftarkan seluruh secret berikut menggunakan `npx wrangler secret put`:

```bash
# Kredensial MySQL cPanel Arenhost untuk OjsContainer (FrankenPHP)
npx wrangler secret put OJS_DB_HOST
npx wrangler secret put OJS_DB_PORT        # isi: 3306
npx wrangler secret put OJS_DB_NAME
npx wrangler secret put OJS_DB_USER
npx wrangler secret put OJS_DB_PASSWORD
npx wrangler secret put OJS_DB_SSL         # isi: true (atau false jika MySQL non-TLS)

# Kunci Kriptografi OJS 3.6 (generate string acak unik, mis. via `openssl rand -base64 32`)
npx wrangler secret put OJS_APP_KEY        # contoh format: base64:<32-byte-base64>
npx wrangler secret put OJS_SALT           # string acak 32+ karakter
npx wrangler secret put OJS_API_KEY_SECRET # string acak 32+ karakter

# VZ Ecosystem SSO (Auth0 accounts.vz.gay / ISNU) & Internal Service Key
npx wrangler secret put AUTH0_CLIENT_SECRET
npx wrangler secret put VZ_ECOSYSTEM_API_KEY

# Opsional: untuk pengiriman email transaksional OJS via Resend tanpa SMTP
npx wrangler secret put RESEND_API_KEY
```

### Catatan Khusus Instalasi Pertama OJS: `OJS_INSTALLED`

- Sebelum web installer OJS dijalankan untuk pertama kali, set:
  ```bash
  npx wrangler secret put OJS_INSTALLED   # isi sementara: Off
  ```
- Setelah instalasi tabel OJS selesai (lihat [Panduan 04](./04-ojs-installation-and-plugins.md)), ubah kembali menjadi `On` agar installer OJS tertutup rapat dan tidak bisa diakses ulang dari publik:
  ```bash
  npx wrangler secret put OJS_INSTALLED   # ubah menjadi: On
  ```
