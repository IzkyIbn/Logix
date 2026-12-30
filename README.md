<p align="center">
  <img src="apps/mobile/assets/images/logix-logo.png" alt="Logo Logix" width="88" height="88" />
</p>

<h1 align="center">Logix</h1>

<p align="center">
  Aplikasi kasir, stok sparepart, dan pengenalan tipe HP lewat foto punggung untuk toko servis handphone.
</p>

<p align="center">
  <a href="#fitur-utama">Fitur Utama</a> ·
  <a href="#cara-kerja">Cara Kerja</a> ·
  <a href="#mulai-cepat-lokal">Mulai Cepat</a> ·
  <a href="#deploy-cloudflare">Cloudflare</a> ·
  <a href="#build-apk-android">Build APK</a>
</p>

---

## Apa itu Logix?

**Logix** adalah aplikasi mobile (Android dan iOS) yang dibangun khusus untuk operasional toko servis HP sehari-hari. Teknisi dan pemilik toko bisa memantau stok sparepart, memotret punggung HP pelanggan untuk mengenali tipenya beserta sparepart yang cocok, lalu membuat nota servis lengkap dengan potongan stok otomatis dan struk digital.

Seluruh backend berjalan di **Cloudflare Workers**, **Cloudflare D1**, dan **Cloudflare Workers AI**, sehingga semua akun yang terhubung dapat mengakses satu katalog model HP dan database foto referensi bersama tanpa perlu menyewa server terpisah.

---

## Fitur Utama

| Modul | Ringkasan |
| --- | --- |
| **Beranda & Laporan** | Grafik penjualan 7 hari, 30 hari, atau bulan berjalan, laba kotor, 5 sparepart terlaris, jasa servis tersering, peringatan stok habis/menipis, dan ekspor CSV (stok, transaksi, mutasi, laba kotor). |
| **Master Sparepart & Kartu Stok** | Pengelompokan otomatis per kategori, pencarian cepat berdasarkan SKU/nama/merek, pencatatan barang masuk dan keluar, riwayat mutasi dengan filter periode, impor CSV/Excel, serta pemetaan kompatibilitas tipe HP otomatis maupun manual. |
| **Pindai Punggung HP** | Kamera langsung dengan auto-fokus, tap-to-focus, senter, dukungan foto tambahan (dekat modul kamera dan bingkai/port), serta pencarian kode model manual (`SM-A125F`, `CPH2387`, dll.). |
| **Database Foto Bersama** | Katalog referensi 290+ model HP populer Indonesia di Cloudflare D1. Semua akun berbagi satu database foto punggung dan memori koreksi (dibatasi maksimal 10 foto per model HP dengan deduplikasi otomatis). Menghapus akun tidak menghapus data katalog maupun foto bersama. |
| **Kasir Servis & Antrean Offline** | Pencatatan pelanggan, tipe HP, keluhan, jasa servis, sparepart cocok, diskon, dan pembayaran (tunai, transfer, QRIS). Transaksi tetap bisa dicatat saat offline dan tersinkron otomatis saat koneksi kembali. |
| **Akun Pemilik & Teknisi** | Masuk dan daftar menggunakan username, pengelolaan akun teknisi oleh pemilik toko, mode kontras tinggi, ganti kata sandi, dan hapus akun permanen. |

---

## Cara Kerja

```text
Aplikasi Mobile (Expo / React Native)
        │
        │  HTTPS + JWT Bearer Token + expo-origin: logix://
        ▼
Cloudflare Worker (logix-api · Hono + Zod)
        ├── Cloudflare D1 (logix)      : Stok, transaksi, akun, katalog 290+ model HP, & media foto
        ├── Cloudflare Workers AI      : Identifikasi punggung HP 2 tahap (OCR kode + ciri kamera/port/bodi)
        └── Cloudflare R2 (opsional)   : Penyimpanan foto tambahan jika R2 diaktifkan di dashboard
```

---

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| **Mobile** | Expo SDK 58, React Native, Expo Router, TanStack Query, NativeWind, `expo-camera`, `expo-secure-store` |
| **Backend API** | Cloudflare Workers, Hono, TypeScript, Zod |
| **Database & Media** | Cloudflare D1 (SQLite terdistribusi), fallback penyimpanan foto di D1 (atau Cloudflare R2 opsional) |
| **Pengenalan Foto** | Cloudflare Workers AI (Gemma 4 26B + Llama 4 Scout) dan mesin skor fisika katalog |
| **Monorepo & Uji** | pnpm workspaces, Turborepo, Node Test Runner, Jest, ESLint |

---

## Struktur Proyek

```text
.
├── apps/
│   ├── mobile/          # Aplikasi Android/iOS (Expo Router + React Native)
│   └── worker/          # Backend Cloudflare Worker (API, migrasi D1, AI kamera)
├── packages/
│   └── shared/          # Kontrak tipe, izin peran, dan identitas aplikasi
├── docs/                # Dokumentasi Cloudflare, arsitektur, dan panduan lokal
└── DESIGN.md            # Spesifikasi sistem desain UI Logix
```

---

## Mulai Cepat (Lokal)

Prasyarat: **Node.js 22.12+** dan **pnpm 10+** (`corepack enable`). Untuk mencoba di HP langsung, pasang **Expo Go** (Android/iOS) di jaringan Wi-Fi yang sama, atau gunakan emulator Android.

1. **Install dependensi**

   ```sh
   pnpm install
   ```

2. **Siapkan variabel rahasia lokal Worker**

   Salin `apps/worker/.dev.vars.example` menjadi `apps/worker/.dev.vars`, lalu isi `JWT_SECRET` dengan teks acak minimal 32 karakter (file `.dev.vars` otomatis diabaikan Git).

3. **Terapkan migrasi database D1 lokal**

   ```sh
   pnpm --filter @logix/worker db:migrate:local
   ```

4. **Jalankan Worker API dan Expo bersamaan**

   ```sh
   pnpm dev
   ```

   - Worker API berjalan di `http://localhost:8787/api/health`
   - Metro bundler Expo berjalan di port `8081` (pindai QR dengan Expo Go atau tekan `a` untuk Android emulator)

---

## Deploy Cloudflare

Panduan konfigurasi lengkap ada di [docs/cloudflare.md](docs/cloudflare.md).

Backend produksi terhubung ke:
- **Worker API**: `https://logix-api.ibnusholeh152.workers.dev`
- **Database D1**: `logix` (migrasi `0001` sampai `0009`)
- **Penyimpanan Foto**: otomatis menggunakan tabel D1 (`media_objects` / `media_chunks`) saat R2 belum aktif, dan otomatis beralih ke bucket R2 jika `r2_buckets` diaktifkan di `apps/worker/wrangler.jsonc`.

Perintah deploy ulang setelah perubahan kode backend:

```sh
pnpm --filter @logix/worker db:migrate:remote
pnpm deploy:worker
```

Jika ingin memperbarui `JWT_SECRET` produksi:

```sh
pnpm --filter @logix/worker exec wrangler secret put JWT_SECRET
```

---

## Build APK Android

Alamat API produksi di `apps/mobile/eas.json` sudah diarahkan ke Worker Cloudflare. Untuk membuat APK Android melalui EAS Build:

```sh
cd apps/mobile
npx eas-cli build --platform android --profile preview
```

---

## Perintah Utama

| Perintah | Fungsi |
| --- | --- |
| `pnpm dev` | Menjalankan Cloudflare Worker lokal (`:8787`) dan Expo Metro (`:8081`) |
| `pnpm test:worker` | Menjalankan seluruh pengujian unit dan end-to-end Worker API |
| `pnpm --filter @starter/mobile test` | Menjalankan pengujian Jest aplikasi mobile |
| `pnpm lint` | Pemeriksaan ESLint seluruh workspace |
| `pnpm typecheck` | Pemeriksaan tipe TypeScript seluruh paket |
| `pnpm deploy:worker` | Deploy backend `logix-api` ke Cloudflare Workers |

---

## Lisensi

Proyek ini menggunakan lisensi [MIT](LICENSE). Lihat juga [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
