# DESIGN.md (Logix)

Panduan desain untuk aplikasi mobile **Logix** (stok sparepart, kasir servis HP, dan pindai punggung HP). Seluruh token warna, ukuran, dan radius di dokumen ini sesuai dengan implementasi aktif di `apps/mobile/src/theme/tokens.ts`.

## 1. Arah Estetika: Modern Precision Workbench

- **Arah baca**: meja kerja operasional untuk teknisi dan kasir konter HP, dengan gaya Modern Precision Workbench dan dial `ENERGY 2 / RHYTHM 2 / MOTION 2`.
- **Karakter visual**: permukaan netral hangat (`#F4F5F3`), sudut squircle lembut (`20-22px`), bayangan ambient tipis (`#0E3A3B`), satu Hero Card berkarakter di Beranda (`#0E3A3B`), dan floating pill bottom dock.
- **Prinsip utama**: setiap elemen punya fungsi nyata. Tanpa paragraf tutorial 2 baris, tanpa tombol ganda, tanpa kartu bertumpuk, dan tanpa panel hitam besar di layar terang.

## 2. Design Tokens

Sumber kode: `apps/mobile/src/theme/tokens.ts`.

| Peran | Hex | Penggunaan & Kontras |
| --- | --- | --- |
| **Canvas (`bg`)** | `#F4F5F3` | Latar belakang utama seluruh layar |
| **Card Surface (`surface`)** | `#FFFFFF` | Kartu konten dengan radius `22px` dan bayangan ambient halus |
| **Input / Subtle Surface (`raised`)** | `#F1F3F2` | Track switch, chip nonaktif, garis pemisah tipis |
| **Primary Brand (`teal` / `primary`)** | `#0E3A3B` | Hero Card Beranda, CTA utama, tab/filter aktif, checkbox terpilih (`12.45:1` dengan `#FFFFFF`) |
| **Signature Accent (`copper`)** | `#E0892B` | Tombol Scan tengah, shutter & sudut viewfinder kamera, sorotan grafik aktif, rasio Sparepart |
| **Primary Ink (`text`)** | `#14181F` | Judul, nama barang, nominal utama (`17.79:1` di `#FFFFFF`, `16.27:1` di `#F4F5F3`) |
| **Secondary Ink (`textSecondary`)** | `#5B6472` | Metadata SKU, subjudul, label sekunder (`5.98:1` di `#FFFFFF`) |
| **Muted Ink (`caption`)** | `#646E7D` | Label sekunder, timestamp, `Harga belum diisi` (`5.16:1` di `#FFFFFF`, `4.72:1` di `#F4F5F3`, lolos WCAG AA) |
| **Aman / Lunas (`success`)** | `#15803D` pada `#ECFDF3` | Status stok aman dan transaksi lunas (`4.76:1`) |
| **Menipis / Peringatan (`warning`)** | `#B45309` pada `#FEF3C7` | Status stok menipis dan peringatan (`4.51:1`) |
| **Habis / Hapus / Error (`danger`)** | `#B91C1C` pada `#FEE2E2` | Status stok habis, hapus barang, pesan error (`5.30:1`; `6.47:1` dengan `#FFFFFF`) |
| **Hero Split Mint (`mint`)** | `#34D399` | Rasio Jasa servis pada Hero Card (`6.48:1` di `#0E3A3B`) |

### Tipografi & Format Data

- **Kapitalisasi**: Sentence case untuk seluruh judul, label form, tombol, dan tab. Singkatan baku (`HP`, `SKU`, `CSV`, `LCD`, `IMEI`, `QRIS`, `IC`) tetap kapital.
- **Angka**: `fontVariant: ["tabular-nums"]` pada semua nominal Rupiah, jumlah stok, dan angka grafik.
- **Format mata uang**: penuh dan konsisten (`Rp 258.000`, `Rp 25.000`) dengan pemisah ribuan otomatis pada input nominal.

## 3. Visualisasi Data

1. **Proportional Split Bar (Hero Card Beranda)**: batang horizontal 9px membagi Jasa servis (`#34D399`) dan Sparepart (`#E0892B`) dengan label persentase kiri-kanan.
2. **Daily Pulse (Tactile Capsule Bars)**: grafik 7 hari (`Min`-`Sab`) dengan batang kapsul abu-abu (`#E2E5E3`) dan hari aktif menyala Copper Amber (`#E0892B`) beserta pill nominal di atasnya.
3. **3-Segment Stock Health Bar**: batang horizontal 3 segmen (`Aman`, `Menipis`, `Habis`) dengan persentase dan legenda yang bisa diketuk untuk langsung menyaring tab `Stok`.
4. **Empty State Ringkas**: saat transaksi `0`, sembunyikan grafik kosong dan tampilkan satu empty state dengan satu CTA utama.

## 4. Navigasi & Spesifikasi Layar

- **Root tabs** (`Beranda`, `Stok`, `Kenali perangkat`, `Transaksi`, `Toko`): tanpa tombol `<`, memakai floating pill bottom dock dengan tombol Scan tengah berwarna Copper Amber (`#E0892B`).
- **Sub-halaman & formulir** (`Transaksi servis`, `Barang masuk`, `Barang keluar`, `Tambah/Edit sparepart`, `Kartu stok`, `Profil`, `Informasi toko`, `Akun teknisi`, `Laporan & ekspor`): menyembunyikan bottom dock, menampilkan header `< Judul`, dan memakai sticky footer untuk tombol simpan utama.
- **Stok sparepart**: search bar + tombol sort, 2 pill dropdown 50/50 (`Semua kategori`, `Semua merek`), 1 baris chip status (`Semua`, `Aman`, `Menipis`, `Habis`), folder kategori accordion tanpa nested card, swipe kiri untuk `Edit`/`Hapus`, dan long-press atau menu `...` -> `Pilih untuk hapus` untuk bulk delete dengan soft-archive pengaman data kasir.
- **Kenali perangkat**: live in-app camera langsung aktif dengan sudut bracket Copper Amber, kontrol Flash, Galeri, dan Shutter terintegrasi di viewfinder, pencarian kode manual inline, dan 2 pill ringkas (`Riwayat pindai`, `Catatan koreksi`).
- **Toko & Profil**: hub `Toko` memakai kartu profil + grouped list rows dengan icon tile pastel (`Informasi toko`, `Laporan & ekspor`, `Jasa servis`, `Data pelanggan`, `Akun teknisi`) + blok `Sinkronisasi & data`. `Profil` memakai avatar Deep PCB Teal dengan ikon kamera Copper di sudut kanan bawah, kolom profil terbagi garis tipis, daftar `Keamanan & akun`, dan sticky footer `Simpan profil`.
