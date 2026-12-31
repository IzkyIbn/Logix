# Logix API di Cloudflare

Backend Logix berjalan di Cloudflare Workers (`logix-api`), Cloudflare D1 (`logix`), dan Cloudflare Workers AI. Pengembangan lokal menggunakan state D1 lokal Wrangler di `apps/worker/.wrangler/` tanpa memerlukan PostgreSQL atau Docker.

## Pengembangan lokal

1. Salin `apps/worker/wrangler.example.jsonc` ke `apps/worker/wrangler.jsonc` lalu isi `database_id` milik D1 Anda. File `wrangler.jsonc` diabaikan Git agar ID database produksi tidak terpublikasi.
2. Salin `apps/worker/.dev.vars.example` ke `apps/worker/.dev.vars` lalu ganti `JWT_SECRET` dengan string acak minimal 32 karakter. File `.dev.vars` diabaikan Git.
3. Jalankan migrasi lokal dari folder root:
   ```sh
   pnpm --filter @logix/worker db:migrate:local
   ```
4. Jalankan Worker dan Metro:
   ```sh
   pnpm dev
   ```

## Konfigurasi produksi

Konfigurasi lokal di `apps/worker/wrangler.jsonc` (tidak di-commit ke Git) terhubung ke:
- Worker: `logix-api` (`https://<your-worker>.workers.dev`)
- D1 Database: `logix` (`<YOUR_D1_DATABASE_ID>`, region APAC)
- AI Kamera: binding `AI` terhubung ke Cloudflare AI Gateway multi-provider (`AI_GATEWAY_ID`, `AI_GATEWAY_PROVIDERS`, opsional `AI_GATEWAY_ROUTE` untuk Dynamic Route atau Model Alias) dengan fallback otomatis ke Workers AI melalui gateway yang sama. Format yang didukung otomatis: `google-interactions` (`google-ai-studio`), `google-generate-content`, `openai-chat` (OpenAI, OpenRouter, Groq, Grok, Z.AI, NVIDIA NIM, dan custom provider lain), serta `anthropic-messages`.
- Menambah key alias atau provider baru di kemudian hari cukup dengan menambah key BYOK di Cloudflare AI Gateway lalu memperbarui variabel `AI_GATEWAY_PROVIDERS` di Cloudflare Dashboard Worker (Settings -> Variables and Secrets) atau `wrangler.jsonc`, tanpa mengubah kode Worker. Tiap entri provider juga mendukung field opsional `extraBody` (misalnya `{"thinking":{"type":"disabled"}}` untuk model reasoning) dan `timeoutMs`. Khusus custom provider (`custom-*`) di gateway terautentikasi, tambahkan secret opsional `AI_GATEWAY_TOKEN` (Cloudflare API Token dengan izin `AI Gateway - Run`) agar permintaan diteruskan lewat endpoint native custom provider.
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
