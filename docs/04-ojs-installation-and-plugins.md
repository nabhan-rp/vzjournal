# 04 — Instalasi Awal Database OJS 3.6, Aktivasi Tema `vzjournal`, & SSO `vzAuth`

Setelah Worker & Container `vzjournal` berhasil ter-deploy pertama kali, database MySQL `wonderpl_vzjournal` masih kosong. Ikuti panduan ini untuk menginisialisasi tabel OJS 3.6, mengaktifkan tema modern VZ, dan menyambungkan SSO akun VZ.

---

## Langkah 1 — Jalankan Instalasi Database OJS 3.6

1. Pastikan secret `OJS_INSTALLED` untuk sementara diset ke `Off`:
   ```bash
   npx wrangler secret put OJS_INSTALLED
   # Masukkan: Off
   ```
2. Tunggu container restart (atau tunggu 2 menit agar container idle tidur, lalu akses ulang) dan buka browser ke:
   **`https://ojs.journal.vz.gay`**
3. Halaman **Open Journal Systems Installation** akan tampil otomatis. Isi formulir dengan teliti:
   - **Administrator Account:** Buat akun Super Admin OJS (username, password kuat, email admin).
   - **Locale:** Primary locale `English` atau `Indonesian` (`id`), tambahkan locale kedua agar dwibahasa aktif.
   - **Directory for uploads:** Pastikan tertulis `vzr2://private` *(jangan diubah menjadi path lokal `/var/...` agar file tersimpan aman di Cloudflare R2)*.
   - **Database Settings:**
     - Driver: `MySQLi`
     - Host: *(isi sama persis dengan `OJS_DB_HOST` Arenhost)*
     - Username / Password / Database Name: *(isi sama persis dengan kredensial MySQL `wonderpl_ojs` / `wonderpl_vzjournal`)*
     - **PENTING:** Hapus centang *"Create new database"* karena database `wonderpl_vzjournal` sudah dibuat dari cPanel Arenhost.
4. Klik **Install Open Journal Systems**. Tunggu proses pembuatan ~130 tabel OJS selesai.
5. **Segera kunci kembali mode instalasi:**
   ```bash
   npx wrangler secret put OJS_INSTALLED
   # Masukkan: On
   ```
   Konfigurasi [`ConfigGenerator.php`](../ojs/serverless/ConfigGenerator.php) akan langsung menulis ulang `config.inc.php` dengan `installed = On`, `files_dir = "vzr2://private"`, dan session KV aktif.

---

## Langkah 2 — Aktifkan Tema Modern `VZ Journal Modern Theme`

Secara default, OJS memakai `Default Theme`. Untuk menggantinya ke antarmuka modern VZ (`#FAFAFA` / `#0B0D11`, tipografi *Plus Jakarta Sans* + *DM Sans*, 3-Zone Header, 2-Column Article Reader):

1. Login ke **`https://ojs.journal.vz.gay`** sebagai Administrator.
2. Masuk ke **Administration → Hosted Journals** (atau untuk masing-masing jurnal: **Website Settings → Appearance → Theme**).
3. Pilih **`VZ Journal Modern Theme`** (`vzjournal`) dan klik **Save**.
4. Opsional: Sesuaikan warna aksen (`accentColour`, default `#1D4ED8`) dan pastikan `portalUrl` mengarah ke `https://journal.vz.gay`.

---

## Langkah 3 — Aktifkan Plugin SSO `VZ Ecosystem SSO` (`vzAuth`)

Plugin [`VzAuthPlugin.php`](../ojs/plugins/generic/vzAuth/VzAuthPlugin.php) sudah tertanam di `ojs/plugins/generic/vzAuth/`.

1. Di OJS Dashboard, buka **Website Settings → Plugins → Installed Plugins**.
2. Cari kategori **Generic Plugins → `VZ Ecosystem SSO (accounts.vz.gay / ISNU OIDC)`** dan centang **Enable**.
3. Pastikan di dashboard Auth0 (`accounts.vz.gay`) atau nantinya **VZ Auth / ISNU (`*.isnu.me`)**, Anda sudah mendaftarkan **Allowed Callback URLs**:
   ```text
   https://ojs.journal.vz.gay/index.php/index/vzauth/callback
   ```
4. Cek halaman login **`https://ojs.journal.vz.gay/index.php/index/login`**: tombol **"Continue with VZ Account"** akan muncul otomatis di atas formulir login standar.
   - Untuk migrasi ke **ISNU (`*.isnu.me`)** nanti, Anda cukup memperbarui variabel `AUTH0_DOMAIN` dan `AUTH0_CLIENT_ID` di `wrangler.jsonc` (serta `AUTH0_CLIENT_SECRET` via `wrangler secret put`).

---

## Langkah 4 — Membuat Jurnal Flagship & Sinkronisasi ke Portal

Agar kartu etalase jurnal di **`https://journal.vz.gay`** tersinkron *real-time* dengan jumlah artikel di OJS MySQL via Hyperdrive, buat jurnal di **Administration → Hosted Journals → Create Journal** menggunakan **Path (`slug`)** yang seragam dengan [`lib/seedCatalog.ts`](../lib/seedCatalog.ts):

| Path (`slug`) | Nama Jurnal | Acronym |
| :--- | :--- | :--- |
| `vzjcs` | VZ Journal of Computing & Native Systems | `VZJCS` |
| `vzjds` | VZ Journal of Data Science, AI & Open Knowledge | `VZJDS` |
| `vzjeh` | VZ Journal of Ecology, Sustainability & Public Health | `VZJEH` |
| `vzjdc` | VZ Journal of Digital Culture, Design & Interactive Media | `VZJDC` |

*(Jurnal tambahan apa pun dengan slug baru yang Anda buat di OJS juga akan otomatis muncul di endpoint `/api/journals` dan halaman `/journals` begitu MySQL Hyperdrive terhubung!)*
