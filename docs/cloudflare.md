# Logix API di Cloudflare

Backend Logix berjalan di Cloudflare Workers (`logix-api`), Cloudflare D1 (`logix`), dan Cloudflare Workers AI. Pengembangan lokal menggunakan state D1 lokal Wrangler di `apps/worker/.wrangler/` tanpa memerlukan PostgreSQL atau Docker.

## Pengembangan lokal

1. Salin `apps/worker/.dev.vars.example` ke `apps/worker/.dev.vars` lalu ganti `JWT_SECRET` dengan string acak minimal 32 karakter. File `.dev.vars` diabaikan Git.
2. Jalankan migrasi lokal dari folder root:
   ```sh
   pnpm --filter @logix/worker db:migrate:local
   ```
3. Jalankan Worker dan Expo:
   ```sh
   pnpm dev
   ```

## Konfigurasi produksi

Konfigurasi aktif di `apps/worker/wrangler.jsonc` terhubung ke:
- Worker: `logix-api` (`https://logix-api.ibnusholeh152.workers.dev`)
- D1 Database: `logix` (`75c469e5-5ebb-47e8-92e8-1c37fa4382d4`, region APAC)
- Workers AI: binding `AI`
- Penyimpanan foto: otomatis memakai tabel D1 (`media_objects` dan `media_chunks` dari migrasi `0009_media_blobs.sql`) ketika bucket R2 belum diaktifkan.

Untuk menerapkan migrasi terbaru ke D1 remote dan deploy Worker:

```sh
pnpm --filter @logix/worker db:migrate:remote
pnpm deploy:worker
```

Untuk mengatur atau merotasi `JWT_SECRET` produksi:

```sh
pnpm --filter @logix/worker exec wrangler secret put JWT_SECRET
```

## Opsional: Mengaktifkan Cloudflare R2

Jika Anda ingin memindahkan penyimpanan foto dari tabel D1 ke bucket R2:
1. Aktifkan R2 di Cloudflare Dashboard.
2. Buat bucket:
   ```sh
   pnpm --filter @logix/worker exec wrangler r2 bucket create logix-photos
   ```
3. Hapus tanda komentar pada baris `r2_buckets` di `apps/worker/wrangler.jsonc`, jalankan `pnpm --filter @logix/worker types`, lalu `pnpm deploy:worker`. Foto lama yang sudah tersimpan di D1 tetap bisa dibaca otomatis.

## Database bersama AI kamera

Semua akun (pemilik maupun teknisi) mengakses satu database katalog HP dan foto referensi punggung bersama di D1:
- Batas maksimal foto referensi adalah 10 foto per model HP (`MAX_PHOTOS_PER_MODEL = 10`) dengan deduplikasi otomatis berbasis hash SHA-256.
- Menghapus akun pengguna hanya mencabut sesi dan menghapus data akun tersebut; katalog model HP, foto punggung referensi, dan riwayat koreksi AI tetap tersimpan untuk akun lain.
