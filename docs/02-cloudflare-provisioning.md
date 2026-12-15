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

#### Opsi A — Lewat Web UI Cloudflare Dashboard (2026 UI)
1. Buka **Cloudflare Dashboard → Storage & Databases (atau Compute) → Hyperdrive → Create configuration**.
2. Pada langkah **Connection Type**, pastikan memilih **`Connect to public database`** *(**JANGAN** pilih `Connect to private database` yang mengarah ke `Cloudflare Workers VPC` / `Cloudflare Access`, karena MySQL shared cPanel Arenhost diakses melalui port publik `3306` dengan Remote MySQL `%`, bukan daemon `cloudflared` tunnel)*.
3. Buat **2 konfigurasi Hyperdrive** berikut:
   - **Konfigurasi 1 (`vzjournal-mysql` — Portal Read Pool):**
     - **Configuration name:** `vzjournal-mysql`
     - **Database / Scheme:** `MySQL`
     - **Host:** `karya.kreasi.org` · **Port:** `3306`
     - **Database name:** `jajanserver_vzjournal_db` · **User:** `jajanserver_vzjournalgay` · **Password:** *(password DB Anda)*
     - **Query caching:** **Enabled** (default `60s`)
   - **Konfigurasi 2 (`vzjournal-mysql-fresh` — Cron Queue Checker):**
     - **Configuration name:** `vzjournal-mysql-fresh`
     - Detail koneksi MySQL sama persis seperti di atas.
     - **Query caching:** **Disabled / Off** (agar pengecekan tabel `jobs` oleh Cron setiap 5 menit selalu membaca status real-time).
4. **Cara mengambil ID Hyperdrive di Web UI baru:** Berbeda dengan KV atau D1 yang memiliki tombol salin ID langsung, GUI Hyperdrive terbaru menampilkan **cuplikan lengkap `wrangler.jsonc` / `wrangler.toml`** setelah konfigurasi dibuat. Salin nilai field `"id"` dari blok `"hyperdrive"` pada cuplikan tersebut, lalu masukkan ke [`wrangler.jsonc`](../wrangler.jsonc) masing-masing untuk binding `HYPERDRIVE` (`vzjournal-mysql`) dan `HYPERDRIVE_FRESH` (`vzjournal-mysql-fresh`).

#### Opsi B — Lewat Wrangler CLI
Gunakan detail koneksi MySQL cPanel Arenhost dari [Panduan 01](./01-arenhost-mysql-setup.md):

```bash
# 1. Binding HYPERDRIVE (Query Caching aktif 60s — untuk baca katalog/artikel cepat di Portal)
npx wrangler hyperdrive create vzjournal-mysql \
  --connection-string="mysql://jajanserver_vzjournalgay:PASSWORD_ANDA@karya.kreasi.org:3306/jajanserver_vzjournal_db"

# 2. Binding HYPERDRIVE_FRESH (Tanpa Query Caching — untuk Smart Cron cek tabel `jobs` akurat)
npx wrangler hyperdrive create vzjournal-mysql-fresh \
  --connection-string="mysql://jajanserver_vzjournalgay:PASSWORD_ANDA@karya.kreasi.org:3306/jajanserver_vzjournal_db" \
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

- **Lewat Web UI Cloudflare Dashboard (GUI):** Buka **D1 SQLite Database → `vzjournal-portal-db` → tab Console**, tempel seluruh isi [`migrations/0001_journal_portal.sql`](../migrations/0001_journal_portal.sql), lalu klik **Execute** hingga tampil `This query successfully executed.`.
- **Atau lewat Wrangler CLI:**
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

# Notifikasi Email Transaksional OJS 3.6 via Brevo API v3 (`xkeysib-...`, sama dengan layanan `vzmail`)
# Bisa diisi via Web UI (Workers & Pages -> vzjournal -> Settings -> Variables and Secrets -> Add -> Secret)
# atau via CLI di bawah ini. Begitu BREVO_API_KEY aktif, OJS otomatis beralih dari mode `log`
# ke bridge sendmail -> ResourceGateway -> Brevo API v3.
npx wrangler secret put BREVO_API_KEY

# Proteksi Bot Cloudflare Turnstile (Site Key `0x4AAAAAAGWaOorjmzmCqhEP` di `wrangler.jsonc`)
# Isi dari Cloudflare Dashboard -> Turnstile -> imy.li +1 (Spin) -> Secret Key
npx wrangler secret put TURNSTILE_SECRET
```

> **Pengaturan Alamat Pengirim Email (`OJS_EMAIL_FROM`):** Secara default, [`wrangler.jsonc`](../wrangler.jsonc) memakai `OJS_EMAIL_FROM="noreply@imy.li"` dan `OJS_EMAIL_FROM_NAME="VZ Journal"` (mengikuti domain terverifikasi di Brevo yang digunakan oleh layanan `vzmail` agar lolos SPF/DKIM/DMARC). Jika kelak domain `vz.gay` atau `journal.vz.gay` sudah terverifikasi di akun Brevo Anda, cukup ubah nilai `OJS_EMAIL_FROM` di `wrangler.jsonc` atau tambahkan sebagai variable di Dashboard Cloudflare.

### Catatan Khusus Instalasi Pertama OJS: `OJS_INSTALLED`

- Sebelum web installer OJS dijalankan untuk pertama kali, set:
  ```bash
  npx wrangler secret put OJS_INSTALLED   # isi sementara: Off
  ```
- Setelah instalasi tabel OJS selesai (lihat [Panduan 04](./04-ojs-installation-and-plugins.md)), ubah kembali menjadi `On` agar installer OJS tertutup rapat dan tidak bisa diakses ulang dari publik:
  ```bash
  npx wrangler secret put OJS_INSTALLED   # ubah menjadi: On
  ```
