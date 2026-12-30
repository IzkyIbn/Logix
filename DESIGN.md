# DESIGN.md (Logix)

Panduan desain resmi untuk aplikasi mobile **Logix** (stok sparepart, kasir servis HP, dan pindai punggung HP). Seluruh token warna, ukuran, dan radius di dokumen ini sesuai dengan implementasi aktif di `apps/mobile/src/theme/tokens.ts`.

## 1. Karakter & Arah Desain

- **Arah baca**: aplikasi kerja harian untuk pemilik dan teknisi konter servis HP, bergaya utilitas modern yang hangat, dengan setelan dial `ENERGY 2 / RHYTHM 2 / MOTION 1`.
- **Karakter visual**: kuning hangat (`#FDC953`) sebagai aksen utama, hitam arang (`#212121`) untuk panel kontras dan penanda aksi penting, serta putih hangat (`#F8F8F8` dan `#FFFFFF`) agar angka harga, stok, dan kode model cepat dibaca di meja kerja.
- **Mode tampilan**: mode terang sebagai dasar, ditambah panel gelap pada halaman Transaksi dan mode kontras tinggi (`highContrastColors`) untuk keterbacaan di bawah lampu terang.
- **Alasan pilihan utama**:
  - Warna kuning hangat dan arang memberi kontras tinggi di luar ruangan dan mudah dibedakan dari aplikasi keuangan yang dominan biru.
  - Sudut membulat lebar (`24px` kartu, `14px` kolom input) membuat area sentuh terasa jelas di layar ponsel.
  - Bayangan hangat tipis (`#3C2D14`) dipakai seperlunya pada kartu utama dan tombol melayang agar layar tetap ringan.
  - Gerak dibatasi pada transisi cepat dan penekanan tombol (dial `MOTION 1`) agar input kasir dan pencarian stok tidak melambat.

## 2. Palet Warna Resmi

Sumber kode: `apps/mobile/src/theme/tokens.ts`.

### Warna Inti & Permukaan

| Token | Hex | Peran | Catatan Kontras |
| --- | --- | --- | --- |
| `yellow` | `#FDC953` | Aksen utama, tombol aksi primer, header beranda, tombol pindai | Dipasangkan dengan teks `#1C1C1C` atau `#212121` |
| `yellowPressed` | `#EAB43B` | Status tekan tombol primer | Lebih gelap satu tingkat dari `yellow` |
| `yellowSoft` | `#FCEFCB` | Chip aktif, latar tombol sekunder, kotak ikon | Dipasangkan dengan `yellowText` (`#805A04`) |
| `yellowText` | `#805A04` | Teks aksen kuning pada latar terang/krem | WCAG AA 5.43:1 di `#FCEFCB`, 6.21:1 di `#FFFFFF` |
| `dark` | `#212121` | Panel gelap Transaksi, latar ikon aplikasi, tombol sekunder gelap | Dipasangkan dengan `#FFFFFF` dan `#FDC953` |
| `darkLine` | `#454545` | Garis tepi kartu di dalam panel gelap | Garis tipis 1px |
| `darkTrack` | `#4F4F4F` | Jalur latar progress bar di panel gelap | Nonaktif / trek latar |
| `bg` | `#F8F8F8` | Latar utama halaman | Putih hangat netral |
| `surface` | `#FFFFFF` | Kartu, kolom input, bilah navigasi bawah, struk | Permukaan bersih |
| `raised` | `#F4F2EE` | Chip nonaktif, switch tab, permukaan lembut | Kontras halus dari `#FFFFFF` |
| `canvas` | `#F5EBE2` | Latar presentasi di luar bingkai ponsel | Krem hangat |
| `border` | `#ECECEC` | Garis pemisah tipis dan bingkai kartu | Netral lembut |
| `borderStrong` | `#DCD8D0` | Garis tepi input dan kartu yang butuh batas tegas | Dipakai pada input dan chip aktif |

### Warna Teks & Status

| Token | Hex | Peran | Catatan Kontras |
| --- | --- | --- | --- |
| `text` / `ink` | `#1C1C1C` | Judul, angka utama, teks isi | Kontras tinggi di atas putih dan kuning |
| `textSecondary` | `#4A4A4A` | Deskripsi halaman, subjudul baris | Netral gelap |
| `caption` | `#636363` | Label kecil, tanggal, kode SKU | WCAG AA 6.02:1 di `#FFFFFF`, 5.66:1 di `#F8F8F8` |
| `textMuted` | `#9A9A9A` | Placeholder input dan ikon navigasi nonaktif | Khusus placeholder dan dekorasi nonaktif |
| `orange` | `#F5682A` | Titik notifikasi, aksen peringatan mencolok | Aksen titik kecil |
| `orangeText` | `#C2410C` | Angka pengeluaran / teks peringatan oranye | WCAG AA 5.18:1 di `#FFFFFF` |
| `orangeSoft` | `#FFF1EB` | Latar chip peringatan oranye | Pasangan `orangeText` |
| `success` / `successSoft` | `#166534` / `#E8F7EE` | Stok aman, transaksi lunas, koreksi tersimpan | Status positif |
| `warning` / `warningSoft` | `#B45309` / `#FFF5E0` | Stok menipis, hasil pindai belum pasti, antrean offline | Status perhatian |
| `danger` / `dangerSoft` | `#B91C1C` / `#FEECEC` | Stok habis, batal transaksi, hapus akun | Status bahaya |

### Mode Kontras Tinggi (`highContrastColors`)

Saat mode kontras tinggi aktif di pengaturan toko: latar menjadi putih murni (`#FFFFFF`), teks utama menjadi hitam murni (`#000000`), garis tepi diperkuat ke `#595959` dan `#1C1C1C`, `yellowText` dipergelap ke `#5C3E00`, dan panel gelap menjadi `#121212`.

## 3. Panduan Desain Logo Logix

Bagian ini dibuat khusus sebagai acuan saat merancang atau memperbarui logo **Logix** agar menyatu dengan tema aplikasi.

### Konsep & Motif Bentuk

- **Bentuk dasar**: monogram huruf **L** geometris dengan sudut membulat (`rounded stroke`, bukan lancip tajam) agar serasi dengan radius kartu dan ikon aplikasi.
- **Ciri khas servis HP**: tambahkan maksimal satu aksen teknis yang terbaca jelas bahkan di ukuran kecil, misalnya:
  - dua jalur lintasan papan sirkuit (PCB) yang berakhir pada titik pad bulat (selaras dengan `LogixReceiptMark` di `apps/mobile/src/components/logix/logo.tsx`), atau
  - bingkai siku pindai kamera (`corner brackets`) yang membingkai huruf **L**.
- **Kesederhanaan**: hindari detail halus, garis lebih tipis dari 4% lebar kanvas, atau lebih dari tiga warna supaya logo tetap tajam di ukuran `24px` (header) maupun `512px` (splash).

### Tiga Varian Warna Logo

1. **Varian Utama (Ikon Aplikasi & Header Login)**
   - Latar: Hitam Arang `#212121` (solid, tanpa gradasi warna-warni).
   - Simbol utama: Kuning Hangat `#FDC953`.
   - Aksen opsional (maksimal satu titik kecil, mis. titik pad sirkuit atau indikator pindai): Oranye `#F5682A` atau Putih `#FFFFFF`.
   - Alasan: kontras sangat kuat di layar beranda HP, langsung cocok dengan bilah kuning di halaman masuk dan tombol pindai.

2. **Varian Terang (Splash Screen & Latar Kuning)**
   - Latar: Kuning Hangat `#FDC953` (sudah terpasang di `app.config.ts` sebagai warna splash).
   - Simbol utama: Hitam Arang `#212121` (atau `#1C1C1C`).
   - Aksen opsional: Putih `#FFFFFF` pada bagian dalam simbol bila diperlukan.

3. **Varian Monokrom (Struk Kertas Putih & Android Monochrome Icon)**
   - Latar: Transparan atau Putih `#FFFFFF`.
   - Garis / simbol: Tinta Hitam `#1C1C1C` (ketebalan garis konsisten, tanpa bayangan dan tanpa isi abu-abu tipis agar bersih saat dicetak di printer thermal).

### Proporsi, Grid, & Area Aman

- **Kanvas kerja**: `1024 x 1024 px` (persegi 1:1), ekspor PNG tanpa kompresi buram + simpan master SVG.
- **Area aman (safe zone)**: letakkan seluruh bentuk simbol di dalam lingkaran tengah berdiameter **66%** (`676 x 676 px`, margin minimal `174 px` dari setiap sisi) agar tidak terpotong oleh masker bulat/squircle Android Adaptive Icon maupun iOS.
- **Sudut pratinjau**: di dalam aplikasi (`LogixLogo`), gambar dipotong dengan `borderRadius = 28%` dari ukuran tampil (`Math.round(size * 0.28)`). File ikon sumber (`icon.png`) tetap diekspor persegi penuh tanpa sudut transparan untuk iOS.
- **Wordmark (opsional untuk materi promosi)**: tulis `Logix` (huruf `L` kapital, sisanya kecil) memakai huruf sans-serif geometris tebal (`700` sampai `800`), tracking sedikit rapat (`-0.02em`), warna `#1C1C1C` di latar terang atau `#FFFFFF` di latar gelap.

### Yang Harus Dihindari di Logo

- Jangan memakai gradasi biru-ungu, neon sian, efek glow/cahaya kabur, atau kilau 3D plastik.
- Jangan menumpuk terlalu banyak objek (mis. obeng + HP + kamera + petir sekaligus dalam satu ikon).
- Jangan menaruh teks kecil di dalam ikon aplikasi karena tidak terbaca di ukuran launcher ponsel.

### File Aset yang Diganti di Proyek

Setelah logo baru selesai dibuat, simpan ke path berikut di `apps/mobile/assets/images/`:

| File | Ukuran & Format | Kegunaan |
| --- | --- | --- |
| `logix-logo.png` | `512 x 512 px` PNG | Logo di halaman Login, Pengaturan, dan Profil |
| `icon.png` | `1024 x 1024 px` PNG (persegi penuh, tanpa transparan) | Ikon utama aplikasi (iOS & umum) |
| `android-icon-foreground.png` | `1024 x 1024 px` PNG transparan (simbol di tengah 66%) | Layer depan Android Adaptive Icon |
| `android-icon-background.png` | `1024 x 1024 px` PNG warna solid `#212121` | Layer belakang Android Adaptive Icon |
| `android-icon-monochrome.png` | `1024 x 1024 px` PNG satu warna putih transparan | Ikon bertema Android 13+ |
| `splash-icon.png` | `512 x 512 px` PNG transparan (simbol `#212121`) | Logo di atas splash screen `#FDC953` |

Catatan: untuk Android Adaptive Icon, ubah juga `android.adaptiveIcon.backgroundColor` di `apps/mobile/app.config.ts` ke `#212121` (atau `#FDC953` jika memilih varian terang) agar cocok dengan latar logo baru.

## 4. Tipografi, Spasi, Radius, & Bayangan

- **Keluarga huruf**: font sistem perangkat (San Francisco di iOS, Roboto di Android) yang paling cepat dirender di React Native, dengan `fontVariant: ["tabular-nums"]` untuk seluruh nominal rupiah, stok, dan nomor nota agar kolom angka sejajar lurus.
- **Skala ukuran huruf (`type`)**:
  - `display`: `28px` (angka ringkasan besar)
  - `title`: `20px` (judul kartu utama / bagian penting)
  - `subtitle`: `16px` (judul baris penting / input teks)
  - `body`: `14px` (teks isi utama, tombol standar)
  - `caption`: `12px` (keterangan sekunder, tanggal, status)
  - `hud`: `11px` (label kolom kapital dengan spasi huruf `0.5px` sampai `0.8px`, chip kecil)
- **Skala spasi (`space`)**: `4, 8, 12, 16, 20, 24, 32 px`. Padding sisi layar standar `16px`.
- **Skala radius (`radius`)**:
  - `chip`: `7px`
  - `field` / `tile`: `14px`
  - `row`: `18px`
  - `card` / `sheet`: `24px`
  - `screen`: `40px`
  - `pill`: `999px` (hanya untuk tombol bulat penuh atau pil status tertentu, bukan semua elemen)
- **Bayangan (`shadows`)**: warna bayangan hangat `#3C2D14`, opasitas rendah (`0.06` sampai `0.09`), dinonaktifkan otomatis saat mode kontras tinggi atau pada daftar kartu stok panjang agar scroll tetap 60fps.

## 5. Komponen & Pola Layar Utama

- **Header atas**: tombol kembali chevron kiri, judul halaman kapital rata tengah, serta avatar toko bulat di kanan (otomatis memakai `StorefrontMark` kuning-arang bila foto toko belum diunggah, dengan titik oranye `#F5682A` saat ada stok minim atau transaksi offline).
- **Navigasi bawah & tombol pindai tengah**: bilah putih solid dengan 4 tab (`Beranda`, `Stok`, `Transaksi`, `Toko`) dan tombol pindai HP bulat (`#FDC953`, menjadi `#212121` saat tab pindai aktif) yang menonjol di tengah. Bilah navigasi otomatis sembunyi saat keyboard terbuka agar bidang ketik leluasa.
- **Beranda**: kanopi kuning hangat di bagian atas yang membingkai kartu folder ringkasan toko, dua kartu fokus (gelap dan putih), daftar transaksi terbaru, serta grafik tren penjualan.
- **Stok & Kasir**: kartu rata tanpa bayangan berat untuk ratusan SKU, tombol tambah/kurang berukuran sentuh minimal `44 x 44 px`, dan modal formulir yang ikut bergeser ke atas saat keyboard aktif.
- **Struk digital**: selalu memakai format tinta hitam (`#1C1C1C`) di atas kertas putih (`#FFFFFF`) bersama emblem `LogixReceiptMark` agar langsung siap dibagikan atau dicetak.
