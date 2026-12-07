# 05 — Pengaturan DNS, Verifikasi Layanan, & Troubleshooting

---

## 1. Pengaturan DNS di Cloudflare (`vz.gay` Zone)

Pastikan keempat subdomain berikut memiliki DNS record yang **Proxied (Awan Oranye ON)** di Cloudflare Dashboard (**DNS → Records**) agar Traffic Routes di `wrangler.jsonc` dapat mencegat request:

| Type | Name | Target / Content | Proxy Status |
| :--- | :--- | :--- | :--- |
| `AAAA` | `journal` | `100::` *(Worker Route Originless Placeholder)* | **Proxied (Orange)** |
| `AAAA` | `jurnal` | `100::` | **Proxied (Orange)** |
| `AAAA` | `ojs.journal` | `100::` | **Proxied (Orange)** |
| `AAAA` | `ojs.jurnal` | `100::` | **Proxied (Orange)** |

*(Catatan: Jika sudah ada record CNAME/A lama yang mengarah ke IP cPanel Arenhost pada `journal` atau `jurnal`, hapus atau ganti menjadi `AAAA 100::` Proxied agar Worker `vzjournal` yang melayani seluruh trafik, bukan server cPanel Apache).*

Pastikan juga **SSL/TLS Encryption Mode** di zona `vz.gay` minimal **Full** atau **Full (Strict)**.

---

## 2. Daftar Cek Verifikasi Setelah Deploy

1. **Multi-Subdomain Routing:**
   - Buka `https://journal.vz.gay` → Header `X-VZ-Served-By: vzjournal-vinext-edge` aktif.
   - Buka `https://jurnal.vz.gay` → Menampilkan portal yang sama dengan badge `jurnal.vz.gay`.
   - Buka `https://ojs.jurnal.vz.gay` → Mengembalikan `301 Moved Permanently` ke `https://ojs.journal.vz.gay/`.
   - Buka `https://journal.vz.gay/docs` dan `https://ojs.journal.vz.gay/docs` → Mengembalikan `404` / `403` + `X-Robots-Tag: noindex, nofollow, noarchive`.
2. **Guest Edge Cache & R2 Streaming (`ojs.journal.vz.gay`):**
   - Kunjungi artikel publik sebagai tamu (tanpa cookie `OJSSID`): request kedua harus menunjukkan header `X-VZ-OJS-Cache: HIT` (Container FrankenPHP tetap tidur tanpa terpicu).
   - Buka gambar/aset di `/public/*`: harus menunjukkan `X-VZ-Journal-Edge: r2-direct`.
3. **Hyperdrive & Open DOI (`journal.vz.gay`):**
   - Kunjungi `https://journal.vz.gay/api/journals` → Pastikan `"hyperdriveConnected": true`.
   - Kunjungi `https://journal.vz.gay/search?q=10.62951/vzjcs.2026.3.4.101` → Menguji Direct DOI Resolver + Crossref + OpenAlex + Workers AI Research Overview.
4. **Google Scholar & OAI-PMH:**
   - Cek *View Page Source* pada halaman artikel di `ojs.journal.vz.gay` untuk memastikan tag `<meta name="citation_title">`, `<meta name="citation_author">`, `<meta name="citation_doi">`, dan `<meta name="citation_pdf_url">` tercetak lengkap.
   - Buka `https://ojs.journal.vz.gay/index/oai?verb=Identify` untuk memverifikasi respons XML OAI-PMH 2.0.

---

## 3. Troubleshooting Error Umum

### A. `503 Service Unavailable — OJS 3.6 submodules are not initialized yet`
- **Penyebab:** Container di-build saat folder `ojs/lib/pkp` kosong.
- **Solusi:** Pastikan di **Workers Builds** Anda menggunakan Build Command **`npm run cf:build`** (bukan `npm run build`), atau di mesin lokal jalankan `npm run ojs:submodules` sebelum `npm run cf:deploy`.

### B. `Hyperdrive connection refused` / Timeout ke Port `3306` Arenhost
- **Penyebab:** Firewall WHM/cPanel Arenhost memblokir koneksi masuk pada port `3306`, atau *Remote MySQL* belum mengizinkan host `%`.
- **Solusi:**
  1. Periksa kembali **cPanel → Remote MySQL®** dan pastikan `%` terdaftar.
  2. Periksa firewall server di WHM (CSF) agar port `3306` terbuka untuk koneksi eksternal.
  3. Uji ulang dengan `npx wrangler hyperdrive get <HYPERDRIVE_ID>` dan pastikan `OJS_DB_SSL` sesuai dengan dukungan TLS server Arenhost (`true` atau `false`).

### C. Login di `ojs.journal.vz.gay` Tiba-Tiba Terkeluar Setelah Beberapa Menit
- **Penyebab:** Binding `JOURNAL_KV` belum terpasang di `wrangler.jsonc` atau `KvSessionHandler` gagal terhubung ke `ResourceGateway`.
- **Solusi:** Periksa `wrangler tail` (atau tab **Observability → Logs** di Cloudflare Dashboard) untuk memastikan tidak ada log error `resource_gateway_error`.

### D. Tampilan `ojs.journal.vz.gay` Masih Memakai Tema Lama / Tidak Bermuat CSS Baru
- **Penyebab:** Cache template Smarty OJS di dalam container atau Guest Edge Cache masih menyimpan versi lama.
- **Solusi:** Di dashboard OJS, masuk ke **Administration → Clear Data Caches** dan **Clear Template Cache**, lalu tunggu masa berlaku `GUEST_CACHE_TTL_SECONDS` (45 detik) berakhir.
