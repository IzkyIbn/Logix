# DESIGN.md (Logix)

Panduan desain lengkap aplikasi mobile **Logix** (Stok & Kasir Servis HP): sistem dual-theme Terang/Gelap (*Circular Reveal*), tipografi lokal *anti-slop*, 3 visualisasi animasi datar khas servis HP (**Jalur PCB**, **Baut HP**, **Baterai HP**), dan aturan layar utama. Seluruh token sesuai implementasi aktif di `apps/mobile/src/theme/tokens.ts`.

## 1. Arah Estetika: Modern Precision Workbench

- **Arah baca**: meja kerja operasional untuk teknisi dan kasir konter HP, gaya Modern Precision Workbench, dial `ENERGY 2 / RHYTHM 2 / MOTION 2`.
- **Karakter visual**: permukaan netral hangat di mode Terang (`#F4F5F3`) atau *carbon-teal* tenang di mode Gelap (`#0B1112`), sudut *squircle* lembut (`20-22px`), bayangan sangat tipis di mode Terang (`shadowOpacity <= 0.04`), tanpa bayangan dengan border `1px solid #1F2D30` di mode Gelap, satu Hero Card di Beranda, dan *floating pill bottom dock*.
- **Prinsip utama**: setiap elemen di layar punya fungsi jelas. Tanpa dekorasi kosong, tanpa paragraf tutorial 2 baris, tanpa tombol ganda, tanpa kartu bersarang, dan tanpa efek *outer glow* / *neon bloom*.

## 2. Design Tokens Dual-Theme

| Peran | Light Mode | Dark Mode ("Dark PCB Workbench") | Penggunaan |
| --- | --- | --- | --- |
| **Canvas (`bg`)** | `#F4F5F3` | `#0B1112` | Latar utama seluruh tab |
| **Card Surface (`surface`)** | `#FFFFFF` | `#121B1D` | Kartu konten (`radius 22px`) |
| **Elevated / Input / Dock** | `#FFFFFF` / `#F1F3F2` | `#182427` | Input cari, dropdown pill, bottom dock |
| **Hero Card Beranda (`heroBg`)** | `#0E3A3B` | `#112E30` (border `#1E4B4E`) | Kartu Omzet utama Beranda |
| **Primary Brand / CTA (`primary`)** | `#0E3A3B` (`#FFFFFF`) | `#ECA04B` (`#0B1112`) | Tombol utama, checkbox terpilih |
| **Filter / Period Aktif** | `#0E3A3B` (`#FFFFFF`) | `#34D399` (`#0B1112`) / `#237A75` (`#FFFFFF`) | Tab periode & chip filter aktif |
| **Signature Accent (`copper`)** | `#E0892B` (`#0B1112`) | `#ECA04B` (`#0B1112`) | Tombol Scan tengah, shutter kamera, aksen grafik aktif, Sparepart |
| **Chart Mint-Teal (`mint`)** | `#34D399` | `#34D399` | Segmen Jasa servis pada Jalur PCB |
| **Primary Ink (`text`)** | `#14181F` | `#EDF1F0` | Judul, nama barang, nominal utama |
| **Secondary Ink (`textSecondary`)** | `#5B6472` | `#9BA8AB` | Metadata SKU, subjudul, label sekunder |
| **Muted Ink (`caption`)** | `#646E7D` | `#899A9E` | Timestamp, label minor, terverifikasi WCAG AA >= 4.5:1 |
| **Aman / Lunas (`success`)** | `#15803D` pada `#ECFDF3` | `#4ADE80` pada `rgba(74,222,128,0.12)` | Status stok aman & transaksi lunas |
| **Menipis / Peringatan (`warning`)** | `#B45309` pada `#FEF3C7` | `#FBBF24` pada `rgba(251,191,36,0.12)` | Status stok menipis & peringatan |
| **Habis / Hapus / Error (`danger`)** | `#B91C1C` pada `#FEE2E2` | `#F87171` pada `rgba(248,113,113,0.14)` | Status stok habis, tombol hapus, error |

### Tipografi Lokal & Format Data

Dibundle lokal di APK (`apps/mobile/assets/fonts/` + `android/app/src/main/assets/fonts/` + `res/font/albert_sans.xml`):

- **Display, Judul, Body & UI Controls:** `Albert Sans` (`400`, `500`, `600`, `700`), tracking ketat (`-0.02em`) untuk angka Omzet besar dan judul halaman.
- **Kode Teknis:** `JetBrains Mono` (`500`) khusus untuk `SKU`, `Invoice`, kode model HP, dan `IMEI`.
- **Kapitalisasi:** Sentence case untuk semua judul, label, tombol, dan tab (kecuali kode SKU dan singkatan baku: `HP`, `SKU`, `CSV`, `LCD`, `IMEI`, `QRIS`, `IC`).
- **Angka:** `tabular-nums` wajib untuk seluruh nominal Rupiah, stok, dan angka grafik; format mata uang penuh (`Rp 258.000`).

## 3. Tema Otomatis & Circular Reveal

- **3 Mode Tema (Default `Otomatis`):** `Otomatis` (mengikuti sistem perangkat), `Terang`, dan `Gelap`.
- **Lokasi kontrol:** tab **Toko -> Tampilan** (`Otomatis | Terang | Gelap` tepat di atas toggle `Mode kontras tinggi`).
- **Animasi Circular Reveal:** meluas dari koordinat sentuh `(x, y)` hingga sudut terjauh layar dalam `420ms` (`cubic-bezier(0.22, 1, 0.36, 1)`), dan dilewati otomatis jika `prefers-reduced-motion` aktif.

## 4. Tiga Visualisasi Data Khas Servis HP

Seluruh grafik datar dan tajam tanpa *outer glow* / *neon bloom*, dan menghormati `prefers-reduced-motion`:

1. **Hero Card (Jalur PCB & Titik Solder):** jalur Jasa servis (`#34D399`) vs Sparepart (`#E0892B`/`#ECA04B`) bertemu pada cincin solder yang bergeser halus `650ms` dengan pulsa sinyal `2.8s`.
2. **Daily Pulse (Baut HP Berulir):** 7 baut vertikal (`Sen` sampai `Min`), hari aktif berwarna Copper dengan pill nominal sebaris di kanan atas judul, animasi ulir naik/turun `650ms` saat nilai berubah, serta putaran mikro saat diketuk.
3. **Kesehatan Stok (Baterai HP 3 Sel):** bingkai baterai horizontal dengan kutub positif di kanan, 3 sel proporsional (`Aman`, `Menipis`, `Habis`), shimmer pengisian `3.2s` di sel hijau, dan segmen/legenda yang langsung menyaring tab Stok.
4. **Empty State Ringkas:** saat transaksi `0`, sembunyikan grafik kosong dan tampilkan satu empty state bersih dengan satu CTA utama.
