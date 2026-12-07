# 01 — Persiapan Database MySQL di cPanel Arenhost (Hybrid Layer)

Dokumen ini menjelaskan cara menyiapkan database relasional untuk mesin **OJS 3.6.0.0 (`ojs.journal.vz.gay`)** menggunakan akun cPanel/WHM **Arenhost Indonesia** (berbagi akun cPanel yang sama dengan `wonderplace`, dengan database terpisah khusus OJS).

> **Catatan:** Portal utama `journal.vz.gay` (Papan Call for Papers, Rak Riset, AI Matrix) menyimpan datanya di **Cloudflare D1 (`JOURNAL_PORTAL_DB`)**, sehingga Portal tetap hidup 100% mandiri di edge Cloudflare walaupun server MySQL Arenhost sedang maintenance.

---

## Langkah 1 — Buat Database & User MySQL di cPanel

1. Masuk ke **cPanel** akun `wonderplace` di Arenhost.
2. Buka menu **Databases → MySQL® Databases**.
3. Pada bagian **Create New Database**, buat database baru khusus OJS:
   - Contoh nama database: `wonderpl_vzjournal` *(sesuaikan dengan prefix akun cPanel Anda)*.
4. Pada bagian **MySQL Users → Add New User**, buat user **terpisah** khusus untuk VZ Journal (jangan disamakan dengan user aplikasi `wonderplace` agar batas koneksi & keamanan terisolasi):
   - Contoh username: `wonderpl_ojs`
   - Buat password acak yang kuat (minimal 20 karakter alfanumerik, hindari karakter `#`, `?`, `@`, `/` bila memungkinkan agar URL connection string tidak perlu encoding rumit).
5. Pada bagian **Add User To Database**:
   - Pilih user `wonderpl_ojs` dan database `wonderpl_vzjournal` → klik **Add**.
   - Centang **ALL PRIVILEGES** → klik **Make Changes**.

---

## Langkah 2 — Buka Akses Remote MySQL (`Port 3306`)

Agar **Cloudflare Hyperdrive** dan **Cloudflare Container (`OjsContainer`)** dapat terhubung ke MySQL Arenhost dari jaringan edge Cloudflare:

1. Di cPanel, buka menu **Databases → Remote MySQL®**.
2. Pada kolom **Host (% wildcard is allowed)**, tambahkan `%` *(atau rentang IP spesifik apabila Anda menggunakan tunnel/proxy)* dengan catatan deskripsi `Cloudflare Hyperdrive & Containers`.
   - **Mengapa `%`?** Node Cloudflare Hyperdrive & Cloudflare Containers berasal dari rentang IP global Cloudflare yang dinamis (`https://www.cloudflare.com/ips/`). Keamanan tetap dijaga lewat **username + password kuat** dan **koneksi SSL/TLS** (`OJS_DB_SSL=true`).
3. **Cek Firewall WHM / Port 3306:**
   - Karena Anda memiliki akses **WHM Reseller**, pastikan port TCP `3306` tidak diblokir oleh firewall CSF/server Arenhost untuk trafik keluar/masuk ke Hyperdrive.
   - Jika suatu saat shared cPanel Arenhost memblokir port `3306` dari luar, Anda memiliki dua solusi cepat:
     1. Hubungi tim support Arenhost untuk membuka/whitelist port `3306` (atau rentang IP Cloudflare) untuk akun Anda, **atau**
     2. Gunakan **Cloudflare Tunnel (`cloudflared`)** / migrasi ke **Serverless MySQL** (lihat bagian akhir dokumen ini).

---

## Langkah 3 — Catat Detail Koneksi

Siapkan catatan sementara (jangan di-commit ke Git) berisi:

- `OJS_DB_HOST`: Hostname server cPanel Arenhost Anda atau IP server MySQL (misal `srvXX.arenhost.id` atau IP publik server — **jangan** pakai `localhost`).
- `OJS_DB_PORT`: `3306`
- `OJS_DB_NAME`: `wonderpl_vzjournal`
- `OJS_DB_USER`: `wonderpl_ojs`
- `OJS_DB_PASSWORD`: *(password user MySQL Anda)*
- `OJS_DB_SSL`: `true` *(ubah ke `false` hanya jika MySQL server Arenhost tidak mendukung koneksi TLS)*.

---

## Opsi Masa Depan: Migrasi ke 100% Pure Serverless MySQL (Tanpa Ubah Kode)

Kapan pun di masa depan Anda ingin memutus ketergantungan pada server cPanel 24/7 dan menjadi **100% Pure Serverless** tanpa kehilangan kompatibilitas plugin OJS 3.6:

1. Buat cluster gratis *scale-to-zero* di penyedia Serverless MySQL (seperti **TiDB Cloud Serverless** region Singapore `ap-southeast-1`).
2. Dump & restore database `wonderpl_vzjournal` ke cluster baru tersebut.
3. Jalankan `npx wrangler hyperdrive update` dengan connection string baru dan perbarui secret `OJS_DB_HOST`, `OJS_DB_NAME`, `OJS_DB_USER`, `OJS_DB_PASSWORD`.
4. **Selesai** — 0 baris kode di `vzjournal` perlu diubah!
