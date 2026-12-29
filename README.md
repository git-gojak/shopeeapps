# Shopee Affiliate Content Tool (MVP Fase 1)

Tool pribadi untuk cari produk Shopee Affiliate yang relevan/trending, lalu
generate caption/thread + script video per platform (Threads, TikTok, YouTube
Shorts, IG Reels, FB Reels), lengkap dengan skor potensi viral, variasi
antar platform, dan ajakan follow otomatis.

Lihat PRD lengkapnya di dokumen "PRD - App Affiliate Shopee Content
Generator" yang sudah dibuat sebelumnya untuk rencana penuh (semua fase).
Ini adalah implementasi Fase 1: koneksi akun + cari produk + generate caption.

## Yang sudah jalan di versi ini

- Cari produk (mode LIVE lewat Shopee Affiliate Open API kalau kredensial
  sudah diisi, atau mode MOCK pakai 6 produk contoh kalau belum)
- Generate caption untuk 5 platform sekaligus, isinya **berbeda tiap
  platform** (hook, urutan kalimat, dan kalimat follow bervariasi)
- Script video (scene-by-scene) untuk TikTok/YouTube Shorts/IG Reels/FB Reels
- Skor potensi viral per caption + alasan skornya
- Link affiliate dengan sub-ID berbeda tiap platform (buat tracking performa)

## Yang BELUM ada (menyusul di fase berikutnya, sesuai roadmap PRD)

- Auto-post langsung ke platform (sekarang: copy manual caption + link)
- Generate naskah pakai LLM beneran (sekarang: template lokal, lihat catatan
  di bawah soal cara nyambungin LLM)
- Riwayat/database naskah yang pernah dibuat

## Cara menjalankan

1. Pastikan Node.js versi 18+ sudah terpasang.
2. Di folder ini, jalankan:
   ```bash
   npm install
   cp .env.example .env
   npm start
   ```
3. Buka `http://localhost:3000` di browser.

Tanpa mengisi `.env` sama sekali, app tetap bisa dicoba penuh pakai **mode
mock** (6 produk contoh) — cocok buat latihan alur sebelum akun Shopee
Affiliate kamu disetujui.

## Menyambungkan akun Shopee Affiliate (mode live)

1. Daftar di https://affiliate.shopee.co.id (approval manual, bisa 5–15 hari).
2. Setelah disetujui, buka dashboard affiliate → bagian **Open API** →
   generate `App ID` dan `App Secret`.
3. Isi ke file `.env`:
   ```
   SHOPEE_APP_ID=...
   SHOPEE_APP_SECRET=...
   ```
4. Jalankan ulang `npm start`. Badge di halaman utama akan berubah jadi
   "mode live".

**Catatan jujur soal autentikasi:** dokumentasi teknis resmi ada di balik
login dashboard affiliate, jadi `src/services/shopeeClient.js` memakai pola
tanda tangan HMAC yang umum dipakai integrasi komunitas (`SHA256Credential`).
Begitu kamu punya akses dashboard, cek ulang format signature di dokumentasi
resminya — kalau beda, tinggal sesuaikan fungsi `buildAuthHeader` di file
itu saja, bagian lain app tidak perlu diubah.

## Menyambungkan Gemini (biar naskah ditulis AI beneran, bukan template)

1. Buka https://aistudio.google.com/apikey, login pakai akun Google, lalu
   klik "Create API key" (gratis, ada kuota harian).
2. Copy API key-nya, isi ke `.env`:
   ```
   LLM_PROVIDER=gemini
   LLM_API_KEY=isi-api-key-kamu-di-sini
   ```
3. Jalankan ulang `npm start`. Badge di halaman utama akan berubah jadi
   "Naskah: Gemini".
4. Kalau suatu saat Gemini error/limit/quota habis, app otomatis jatuh
   balik ke template lokal untuk request itu (lihat log di terminal) —
   jadi app tidak akan nge-crash walau API-nya lagi bermasalah.

Model default `gemini-2.0-flash` (cepat & murah). Bisa diganti lewat
`LLM_MODEL` di `.env` kalau mau model lain.

## Struktur folder

```
server.js                      entry point Express
src/routes/api.js              endpoint: /api/status, /api/products, /api/generate
src/services/shopeeClient.js   integrasi Shopee Affiliate Open API (+ mock)
src/services/captionGenerator.js  generator caption/script + skor viral
public/                        frontend (HTML/CSS/JS polos, tanpa framework)
```
