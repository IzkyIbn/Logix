<!-- PRD versi 14 dari BikinPakeAI. File ini ditimpa oleh `npx @bikinpakeai/cli plan pull`: ubah PRD di BikinPakeAI, bukan di sini. -->

# PRD — Project Requirements Document

## 1. Overview

Aplikasi ini bernama **Logix** (package name Android / bundle id iOS **`com.logix.kyy`**) — **aplikasi HP untuk pemilik toko servis handphone** yang dipakai sendiri sehari-hari. Masalah utamanya: pencatatan stok sparepart (LCD, baterai, konektor charger, IC, dll.) biasanya masih manual atau di buku, sehingga sering selisih, tidak tahu stok tinggal berapa, dan sulit menghitung untung. Di sisi lain, saat teknisi menerima servis, sering harus menebak-nebak tipe HP dan mengecek satu-satu apakah sparepart-nya ada di rak.

Tujuan utama aplikasi:

1. **Stok sparepart tercatat rapi dan real-time** — setiap masuk dan keluar langsung tercatat, jumlahnya selalu akurat.
2. **Kasir teknisi cepat dan anti-salah** — sekali transaksi bisa mencatat jasa servis + sparepart yang dipakai, total, pembayaran, dan stok otomatis berkurang.
3. **Tipe HP dikenali dari kamera** — cukup potret bagian belakang HP: aplikasi membaca **kode model** yang tercetak di punggung HP (dan bila tidak terbaca, menilai **bentuk & posisi modul kamera, posisi flash, dan posisi sensor sidik jari bila ada di punggung**), lalu langsung menampilkan daftar sparepart yang cocok untuk tipe tersebut beserta sisa stoknya, siap dimasukkan ke transaksi.
4. **Kondisi toko terlihat sekilas di beranda** — begitu aplikasi dibuka, ada **grafik penjualan** (7 hari terakhir, 30 hari, atau bulan ini), komposisi pendapatan jasa vs sparepart, sparepart terlaris, dan daftar stok minim.
5. **Tampilan konsisten bertema gelap HUD** — seluruh layar memakai satu bahasa visual gelap futuristik dengan aksen cyan (rinciannya di bab 8), supaya aplikasi terasa satu kesatuan dan tetap enak dibaca saat dipakai di toko.

Hasil akhir: pemilik toko punya satu aplikasi di HP untuk tahu stok sekarang, catat transaksi servis, dan tahu sparepart apa yang cocok untuk HP yang sedang di tangan teknisi — dalam hitungan detik.

## 2. Requirements

**Kebutuhan utama proyek**

- **Platform:** aplikasi mobile (Android & iOS) berbasis **Expo**, terhubung ke **REST API yang berjalan di Cloudflare Workers**, dengan **Cloudflare D1** sebagai database dan **Cloudflare R2** untuk foto. **Semua data tinggal di Cloudflare** — tidak ada server, database, atau file yang disimpan di PC/laptop toko.
- **Identitas aplikasi:** nama yang tampil di HP (di bawah ikon) adalah **Logix**; **package name Android `com.logix.kyy`**, **bundle id iOS `com.logix.kyy`**, dan slug Expo `logix`. Identitas ini dipakai konsisten di konfigurasi aplikasi, proses build, dan seluruh layar (mis. judul di layar login dan struk).
- **Pengguna:** saat ini hanya pemilik toko (satu pengguna nyata), tetapi sistem mengakui "akun teknisi" agar nanti mudah ditambah bila toko punya karyawan.
- **Login wajib** untuk melindungi data stok dan transaksi; pemilik bisa **mengatur profilnya sendiri** kapan saja (nama, email, nomor HP, foto profil, ganti kata sandi) — semuanya tersimpan di Cloudflare.
- **Pencatatan stok harus cepat dilakukan di HP** — idealnya 3–4 ketukan untuk satu barang masuk/keluar, karena dilakukan sambil berdiri di toko.
- **Stok tidak boleh pernah negatif** dan setiap perubahan stok harus punya jejak (siapa, kapan, untuk transaksi apa).
- **Data stok yang sudah ada bisa langsung diimpor** — pemilik sudah punya daftar sparepart di spreadsheet dengan kolom **Toko · SKU · Nama · Kategori · Merek HP · Merek Part · Stok · Menipis ≤ · Aman ≥ · Modal · Jual · Margin · Status** (contoh: SKU-001 … SKU-075). Aplikasi menyediakan **impor CSV/Excel** memakai kolom yang sama: **pratinjau dulu** sebelum disimpan, baris bermasalah dilewati/ditandai, dan **SKU dipakai sebagai kunci** sehingga barang yang sudah ada tidak tergandakan. **Status dan Margin tidak perlu diisi manual** — dihitung aplikasi: status dari Stok dibanding Menipis ≤ / Aman ≥ (Habis / Menipis / Aman), margin = Jual − Modal.
- **Boleh ada simpanan lokal di HP (local storage/SQLite)** — aplikasi menyimpan salinan data master, stok, dan daftar tipe HP di perangkat agar layar terbuka cepat dan tetap bisa dipakai saat sinyal jelek, serta menyimpan **antrean transaksi** yang belum terkirim. Sumber kebenaran tetap Cloudflare: semua data yang tersimpan di HP hanya salinan yang disinkronkan, stok tetap dipotong di cloud sehingga tidak bisa selisih.
- **Pengenalan tipe HP bertumpu pada dua petunjuk yang bisa dibaca kamera: kode model dan ciri fisik punggung.** **Kode model** yang tercetak di punggung HP (mis. `SM-A125F`, `M2101K7AG`, `CPH2185`) dibaca lalu dicocokkan ke katalog — ini penentu utama karena kodenya unik per model. Bila kode tidak terbaca (pudar, terhapus, tertutup casing), sistem memakai **bentuk & posisi modul kamera, posisi flash, dan posisi sensor sidik jari bila ada di punggung**: bentuk modul (kotak, persegi panjang, bulat/pil), posisi modul di punggung HP, jumlah lensa & susunannya, **lebar modul** dibanding lebar bodi HP, dan posisi sensor sidik jari. Hasilnya tetap selalu bisa **dikonfirmasi manual** bila gambar kurang jelas — aplikasi tidak boleh memaksa hasil tebakan.
- **Database foto referensi HP populer Indonesia sudah tersedia di Cloudflare sejak awal:** ratusan model HP yang paling sering masuk ke toko servis (Samsung, Xiaomi/Redmi/POCO, Oppo, Vivo, Realme, iPhone, Infinix, Tecno, itel, Honor, Advan, Polytron) beserta foto bagian belakangnya disiapkan sebagai data awal di D1 + R2, sehingga kamera sudah punya bahan pembanding pada hari pertama pemakaian dan akurasinya tinggi tanpa harus melatih apa pun.
- **Data tipe HP dan kompatibilitas sparepart harus bisa ditambah sendiri oleh pemilik toko** lewat aplikasi, karena model HP baru terus muncul.
- **Aplikasi belajar dari koreksi — lewat pilihan "Bukan ini":** bila hasil kenali salah, pengguna menekan **"Bukan ini"** lalu memilih tipe HP yang benar (atau mengetik kode modelnya). Sistem menyimpan pasangan **salah → benar** itu, memakai foto pindai sebagai **foto referensi berlabel** untuk model yang benar, **memperbaiki pemetaan kode model** bila kode yang terbaca ternyata milik model lain, dan **menurunkan skor kandidat yang pernah ditolak** pada foto dengan ciri kamera serupa. Semua koreksi berlaku otomatis untuk pemindaian berikutnya — tanpa melatih ulang model AI dan tanpa biaya — sehingga kesalahan yang sama tidak terulang.
- **Bila ragu, aplikasi bertanya — bukan menebak:** kalau ada dua model atau lebih yang sama-sama mungkin, aplikasi mengajukan **1–3 pertanyaan singkat pilihan ganda** tentang ciri yang membedakan kandidat (mis. "Ada sensor sidik jari di punggung?", "Modul kameranya bulat atau kotak?", "Flash-nya di dalam modul atau di samping?"). Pengguna cukup mengetuk jawabannya (boleh dilewati), hasil langsung menyempit; jawaban itu juga disimpan sebagai **konfirmasi ciri** model, sehingga pertanyaan yang sama tidak perlu ditanya lagi.
- **Tampilan memakai tema gelap HUD "Logix HUD"** — latar biru-hitam, permukaan gelap, aksen cyan menyala, sudut membulat, dan tipografi monospace untuk angka & kode model. Satu set token warna/tipografi/spacing/radius/elevasi dipakai di semua layar (rinciannya di bab 8), bukan warna yang diatur per layar. Identitas visualnya memakai **logo Logix**: ikon kaca gelap bersudut membulat dengan jalur sirkuit neon huruf "L" bergradasi cyan → ungu, dipakai di ikon aplikasi, splash screen, dan layar login.
- **Hemat biaya — hosting 100% Cloudflare, Rp 0/bulan:** API di **Cloudflare Workers**, database di **Cloudflare D1**, foto di **Cloudflare R2**, pengenalan gambar di **Workers AI**. Semuanya masuk paket gratis: tidak ada VPS, tidak ada komputer toko yang harus menyala, tidak ada tagihan bulanan, dan tidak ada layanan berbayar yang dipakai.
- **Keamanan dasar:** foto dan data transaksi hanya bisa diakses setelah login; foto disimpan di bucket R2 yang bersifat privat dan hanya bisa dibuka lewat tautan sementara yang dibuat API.

## 3. Core Features

### Fase 1 — Fondasi & Stok Sparepart (prioritas pertama)

1. **Master Tipe HP** — daftar merek + model (mis. Samsung Galaxy A12, Xiaomi Redmi Note 10, iPhone 11), termasuk tahun rilis, foto referensi bagian belakang, dan catatan.
2. **Master Sparepart** — data barang memakai kolom yang sudah dipakai pemilik: **Toko** (nama toko/cabang, mis. "Kyy"), **SKU** (mis. `SKU-075`, unik), **Nama** utuh (mis. "TOMBOL ON OFF VOL OPPO A3S CPH 1853/REALME 2/REALME C1 BLACK"), **Kategori** (LCD, Tombol Luar, Fleksibel, Papan Cas, baterai, konektor, IC, casing, aksesoris, lain), **Merek HP** (boleh lebih dari satu, mis. "Oppo / Realme", "Infinix / itel / Tecno"), **Merek Part** (kualitas/merk part: ORI Super, Black Meetoo, OG Super — opsional), **Stok**, **Menipis ≤**, **Aman ≥**, **Modal**, **Jual**, **Margin** (otomatis = Jual − Modal), **Status** (otomatis: **Habis** bila stok 0 · **Menipis** bila stok ≤ Menipis ≤ · **Aman** bila stok ≥ Aman ≥), **kode pemasok** (angka di ujung nama barang, mis. `/42639`), dan lokasi rak. Nama barang disimpan utuh (tidak dipotong) karena memuat daftar tipe HP. Termasuk **Impor Sparepart dari CSV/Excel**: unggah file → aplikasi menampilkan **pratinjau** (jumlah baris baru, baris yang SKU-nya sudah ada, baris bermasalah) → pengguna memilih "lewati" atau "perbarui yang sudah ada" → baru disimpan; barang yang harga jualnya masih 0 ditandai **"harga jual belum diisi"** (bukan dianggap rugi).
3. **Pemetaan Kompatibilitas** — menentukan satu sparepart cocok untuk tipe HP mana saja (bisa banyak tipe sekaligus), dan sebaliknya. Ditambah **Ekstrak Kompatibilitas dari Nama Barang**: karena nama barang sudah memuat daftar tipe HP dipisah "/" beserta varian & kode pemasok di ujung (mis. "… A53 2020/A33 2020/A32 2020/REALME 7i/… BLACK MEETOO/43974"), aplikasi otomatis **mengusulkan** pasangan tipe HP dari nama itu lewat pratinjau sebelum disimpan — jadi daftar sparepart cocok hasil pindai langsung terisi tanpa input satu-satu.
4. **Stok Masuk** — catat pembelian/restok: barang, jumlah, harga modal, pemasok (opsional), catatan.
5. **Stok Keluar** — catat pengeluaran barang di luar transaksi servis (rusak, hilang, retur, dipakai sendiri).
6. **Kartu Stok / Riwayat Mutasi** — daftar semua pergerakan stok per barang, dengan filter tanggal dan tipe mutasi.
7. **Peringatan Stok Minim** — memakai dua ambang yang diisi pemilik (**Menipis ≤** dan **Aman ≥**); status tiap barang dihitung otomatis (**Habis** / **Menipis** / **Aman**) dan ditampilkan sebagai chip berwarna (Habis = merah, Menipis = kuning, Aman = hijau). Daftar barang Habis & Menipis tampil mencolok di halaman utama.
8. **Pencarian Cepat** — cari sparepart berdasarkan nama, SKU, kategori, merek HP, merek part, atau kode pemasok, plus filter status (Aman / Menipis / Habis) dan kategori.
9. **Simpanan Lokal & Sinkronisasi** — aplikasi menyimpan salinan data master, stok, dan tipe HP di HP agar layar terbuka instan dan tetap terbaca saat sinyal jelek; salinan diperbarui otomatis setiap kali data berubah di cloud, dengan penanda "terakhir diperbarui".
10. **Tema Gelap HUD "Logix HUD" (Design System)** — seluruh layar memakai satu bahasa visual gelap futuristik bergaya HUD: latar biru-hitam (#060A14), permukaan #101626, garis tipis, sudut membulat, aksen cyan menyala (#0DE5FF), dan glow halus pada elemen aktif. Termasuk token warna, skala tipografi (angka & kode model pakai font monospace), spacing kelipatan 4, radius, 5 level elevasi, serta komponen dasar (tombol, input, chip, alert, kartu, navigasi bawah) yang dipakai seragam, termasuk **logo & ikon aplikasi (ikon kaca bersirkuit neon huruf "L")** untuk ikon HP, splash screen, dan layar login — rincian di bab 8.

### Fase 2 — Kasir Teknisi

11. **Katalog Jasa Servis** — daftar jasa (ganti LCD, ganti baterai, flash software, servis konektor) beserta tarif standar.
12. **Transaksi Servis (Kasir)** — satu transaksi berisi: data HP pelanggan (tipe HP, keluhan), **jasa servis**, dan **sparepart yang dipakai**; total dihitung otomatis.
13. **Pengurangan Stok Otomatis** — begitu transaksi tersimpan di cloud, stok sparepart yang dipakai langsung berkurang, dan tercatat di kartu stok sebagai "keluar karena servis".
14. **Pembayaran & Kembalian** — metode bayar (tunai, transfer, QRIS), jumlah uang diterima, kembalian otomatis, diskon.
15. **Nomor Invoice & Status** — setiap transaksi dapat nomor unik; status: Belum Bayar → Lunas → Batal/Servis batal (stok dikembalikan).
16. **Struk / Nota Digital** — ringkasan transaksi yang bisa dibagikan (PDF/gambar) ke pelanggan.
17. **Data Pelanggan Sederhana** — nama, nomor HP, catatan; dipakai untuk riwayat servis pelanggan.
18. **Riwayat Transaksi** — daftar transaksi dengan filter tanggal, status, dan pencarian nomor invoice.
19. **Antrean Transaksi Offline** — transaksi tetap bisa disusun saat internet putus: tersimpan di antrean lokal HP, lalu terkirim sendiri begitu tersambung. Setiap transaksi membawa kode unik dari HP sehingga tidak pernah tercatat dua kali; nomor invoice final diberikan cloud saat transaksi terkirim.

### Fase 3 — Kamera Pengenal Tipe HP

20. **Pindai Bagian Belakang HP** — buka kamera di dalam aplikasi, arahkan ke punggung HP sehingga **modul kamera, flash, sensor sidik jari (bila ada di punggung), dan tulisan kode model ikut masuk bingkai** (ada panduan bingkai di layar), lalu ambil foto (dikompres sebelum dikirim ke cloud).
21. **Katalog Referensi HP Populer Indonesia** — database awal berisi **ratusan model HP populer di Indonesia**, sudah terpasang di Cloudflare (daftar model di D1, foto di R2). Tiap model menyimpan: **kode model** (mis. `SM-A125F`, `M2101K7AG`, `CPH2185`; bisa lebih dari satu untuk varian/region), **ciri fisik punggung** (jumlah lensa, susunan, bentuk & posisi modul, lebar modul dibanding lebar bodi, **posisi flash**, dan **posisi sensor sidik jari** bila ada di punggung), dan **foto bagian belakang**. Katalog bisa dilihat, dicari, ditambah, dan dilengkapi pemilik; ada tombol "Perbarui katalog referensi" untuk menarik pembaruan katalog dari cloud.
22. **Kenali Tipe HP dari Kode Model** — Workers AI membaca tulisan kode model di punggung HP dari foto, lalu kode itu dicocokkan ke katalog: kode sama persis = tipe HP langsung ketemu dengan keyakinan tinggi; kode yang terbaca sebagian/salah ketik (mis. `SM-A125` tanpa akhiran) dicocokkan sebagian ke daftar kode yang ada. Kode yang belum ada di katalog ditampilkan sebagai petunjuk "kode belum terdaftar" dan bisa langsung dipakai menambah model baru.
23. **Kenali Tipe HP dari Ciri Fisik Punggung (Kamera, Flash, Sidik Jari)** — bila kode model tidak terbaca atau belum ada di katalog, sistem menilai ciri fisik punggung HP yang terlihat di foto: **jumlah lensa & susunannya** (2 sejajar, 3 segitiga, 4 kotak, dsb.), **bentuk modul kamera** (kotak bersudut, persegi panjang, bulat/pil), **posisi modul** di punggung HP (pojok kiri atas, tengah atas, kanan atas, tengah), **lebar modul dibanding lebar bodi HP**, **posisi flash** (menyatu di dalam modul, di samping kanan/kiri, di atas, atau di bawah modul), dan **posisi sensor sidik jari** bila ada di punggung (di dalam modul kamera, bulat di tengah atas, kotak di tengah punggung, di samping modul — atau dicatat "tidak ada di punggung" bila sensornya di layar/samping). Tiap ciri diberi **bobot berbeda**: posisi sensor sidik jari dan bentuk/posisi modul paling pembeda karena banyak model hanya berbeda di situ, jumlah lensa berikutnya. Ciri ini dinilai dari foto lalu dicocokkan ke tabel ciri di katalog; skor tertinggi jadi tebakan, dan 2–3 kandidat terdekat diputus dengan membandingkan foto ke **foto referensi di R2**. Hasil ditampilkan sebagai tipe HP + tingkat keyakinan (mis. "Redmi Note 10 · yakin 92%") beserta alasannya — dari kode model, atau dari kemiripan punggung.
24. **Tampilkan Sparepart Cocok (langsung)** — setelah tipe HP dikenali, tampil daftar sparepart yang kompatibel, lengkap dengan **sisa stok** dan harga jual, diurutkan dari yang stoknya tersedia.
25. **Tambahkan ke Transaksi Sekali Ketuk** — pilih sparepart dari hasil pindai, langsung masuk ke keranjang transaksi kasir yang sedang berjalan.
26. **Tombol "Bukan ini" & Koreksi Manual** — bila hasil ragu atau salah, pengguna menekan **"Bukan ini"** lalu memilih tipe HP yang benar dari daftar, **atau mengetik kode modelnya** (mis. `SM-A125F`) untuk langsung menuju tipe HP tersebut. Setiap penekanan "Bukan ini" dicatat sebagai pasangan **salah → benar** dan langsung dipakai untuk pembelajaran (lihat fitur 29), bukan hanya dibuang.
27. **Riwayat Pindai** — log setiap pemindaian: foto, **kode model yang terbaca**, **ciri kamera yang terdeteksi**, hasil dugaan, tingkat keyakinan, **pertanyaan penentu yang diajukan & jawabannya**, apakah dikonfirmasi/dikoreksi.
28. **Manajemen Foto Referensi & Ciri Punggung** — tambah foto bagian belakang per tipe HP dari dalam aplikasi (kamera atau galeri) sekaligus mengisi/mengoreksi **kode model**, **ciri modul kamera**, **posisi flash**, dan **posisi sensor sidik jari**-nya, agar pengenalan makin tepat untuk model yang sering masuk; semuanya tersimpan di cloud dan langsung ikut dipakai saat mengenali.
29. **Belajar dari Koreksi (AI Terus Membaik Sendiri)** — setiap kali pengguna memilih **"Bukan ini"**, koreksi itu dipakai untuk pemindaian berikutnya: (a) **foto pindai disimpan sebagai foto referensi berlabel** untuk model yang benar (`source = correction`); (b) **pemetaan kode model diperbaiki** — bila kode `SM-A125F` tadinya menunjuk model salah, kode itu dipindahkan ke model yang benar beserta catatan variannya; (c) **kandidat yang pernah ditolak diturunkan skornya** untuk foto dengan ciri kamera/kode serupa, dan model yang benar dinaikkan; (d) bila dua model sering tertukar, layar pindai **menanyakan pilihannya langsung** ("Redmi Note 10 atau Redmi Note 10 Pro?") alih-alih menebak satu; (e) keyakinan tiap model **disesuaikan otomatis** berdasarkan riwayat koreksinya. Tersedia **halaman Ringkasan Belajar**: daftar koreksi terakhir, jumlah koreksi per model, dan model yang paling sering salah tebak — jadi pemilik tahu model mana yang perlu ditambah fotonya. Semua pembelajaran lewat data (koreksi + foto referensi), bukan pelatihan ulang model AI, dan langsung berlaku.
30. **Tanya Pengguna bila Ragu (Pertanyaan Penentu)** — kalau setelah pindai masih ada 2 kandidat atau lebih yang sama-sama mungkin (keyakinan rendah atau skor berdekatan), aplikasi **tidak langsung menebak**: muncul **1–3 pertanyaan singkat pilihan ganda** tentang ciri yang membedakan kandidat itu — mis. "Ada sensor sidik jari di punggung?" (di modul kamera / bulat di tengah / tidak ada), "Modul kameranya bulat, kotak, atau pil?", "Flash-nya di dalam modul atau di samping?", "Jumlah lensa 2, 3, atau 4?". Pertanyaan dipilih dari **ciri yang paling membedakan kandidat teratas** (bukan daftar pertanyaan tetap), jadi biasanya cukup 1–2 ketukan; **boleh dilewati** dan pilih tipe HP manual. Jawaban langsung menyempitkan kandidat sampai tinggal satu, dan **dicatat sebagai konfirmasi ciri** untuk model itu sehingga pertanyaan serupa tidak perlu ditanya lagi dan katalog makin lengkap.

### Fase 4 — Laporan & Penyempurnaan

31. **Dashboard Ringkasan** — penjualan hari ini/bulan ini, jumlah transaksi, jasa tersering, sparepart terlaris, barang stok minim — **ditampilkan di halaman utama (beranda)** begitu aplikasi dibuka.
32. **Grafik di Beranda (Chart)** — halaman utama menampilkan **grafik penjualan** yang mudah dibaca sekilas: **grafik batang penjualan 7 hari terakhir** (tinggi batang = total penjualan hari itu), **tren 30 hari** / bulan berjalan, **grafik donat komposisi pendapatan** (jasa vs sparepart), dan **batang 5 sparepart terlaris**. Ada pilihan periode (7 hari / 30 hari / bulan ini), **ketuk batang grafik** untuk melihat rinciannya (tanggal, jumlah transaksi, total), dan angka ringkas di atas grafik (total penjualan, jumlah transaksi, rata-rata per transaksi). Grafik digambar dari data ringkasan yang dihitung di server (1 permintaan untuk semua grafik), memakai pustaka grafik gratis untuk React Native, dan tetap tampil dari salinan lokal saat sinyal jelek.
33. **Laporan Laba Kotor** — pendapatan jasa + sparepart (harga jual) dikurangi harga modal sparepart, per periode.
34. **Laporan Stok** — nilai persediaan, mutasi per periode, barang lambat terjual.
35. **Ekspor Data** — ekspor laporan dan daftar stok (CSV) untuk dibuka di luar aplikasi.
36. **Profil Pengguna (Atur Profil)** — halaman **Profil** untuk mengatur identitas pemilik/teknisi: **foto profil** (ambil dari kamera atau galeri, disimpan di R2), **nama**, **email** (dipakai untuk login), dan **nomor HP**. Tersedia juga **ganti kata sandi** (masukkan kata sandi lama, kata sandi baru, lalu ulangi; minimal 8 karakter) — setelah email atau kata sandi diganti, sesi diminta masuk ulang. Nama & foto profil tampil di halaman utama dan sebagai penanda siapa yang mencatat (mis. di kartu stok "dicatat oleh …" dan di struk sebagai kasir).
37. **Pengaturan Toko** — nama toko, alamat, nomor HP toko, footer struk, dan pengelolaan akun (tambah/nonaktifkan akun teknisi).

## 4. User Flow

**A. Persiapan awal (sekali saja)**
1. Pemilik toko buka aplikasi, login.
2. Katalog referensi HP populer Indonesia sudah terisi otomatis → pemilik cukup menambah model yang belum ada (lewat kamera, saat ada HP di meja).
3. Masuk ke Master Sparepart → **Impor** daftar sparepart yang sudah ada (file CSV/Excel berkolom Toko, SKU, Nama, Kategori, Merek HP, Merek Part, Stok, Menipis ≤, Aman ≥, Modal, Jual) → cek pratinjau → simpan; atau tambah barang satu-satu: nama, kategori, modal, jual, stok awal, Menipis ≤, Aman ≥.
4. Untuk tiap sparepart, pilih tipe HP yang cocok (kompatibilitas) — atau pakai **Ekstrak Kompatibilitas dari Nama Barang** lalu cek usulannya.

**B. Restok barang (stok masuk)**
1. Buka halaman Stok → tombol "Barang Masuk".
2. Pilih/cari sparepart, isi jumlah & harga modal.
3. Simpan → stok bertambah, kartu stok mencatat "masuk".

**C. Melayani servis (alur utama kasir + kamera)**
1. Pelanggan datang bawa HP. Pemilik/teknisi buka menu **Kasir** → tambah transaksi baru.
2. Ambil **kamera** → potret bagian belakang HP sampai **modul kamera, flash, sensor sidik jari (bila ada di punggung), dan kode model** (tulisan kecil di punggung HP, mis. `SM-A125F`) masuk bingkai.
3. Aplikasi menampilkan hasil: **kode model yang terbaca** → tipe HP (+ tingkat keyakinan). Kalau kode tidak terbaca, tipe HP ditebak dari **bentuk & posisi modul kamera, posisi flash, dan posisi sensor sidik jari**.
4. Kalau masih ragu (dua model atau lebih sama-sama mungkin), aplikasi mengajukan **1–3 pertanyaan singkat pilihan ganda** tentang ciri yang membedakan — mis. "Ada sensor sidik jari di punggung?", "Modul kameranya bulat atau kotak?", "Flash-nya di dalam modul atau di samping?". Cukup ketuk jawabannya (boleh dilewati) → tipe HP jadi pasti, dan jawaban itu disimpan sebagai konfirmasi ciri model.
5. Jika benar → lanjut. Jika ragu/salah → tekan **"Bukan ini"**, lalu **pilih tipe HP yang benar atau ketik kode modelnya**; aplikasi mencatat pasangan salah→benar, menyimpan foto + kode itu sebagai referensi berlabel, dan memperbaiki pemetaan kodenya sehingga pemindaian berikutnya langsung benar. Bila kodenya belum terdaftar, aplikasi menawarkan menambah model HP baru sekaligus.
6. Aplikasi menampilkan **daftar sparepart yang cocok** untuk tipe tersebut beserta sisa stok.
7. Pilih sparepart yang akan dipakai (mis. LCD) → masuk keranjang; tambahkan **jasa servis** (mis. "Ganti LCD").
8. Total dihitung otomatis; isi metode bayar & uang diterima → kembalian muncul.
9. Simpan transaksi → **stok sparepart otomatis berkurang**, nomor invoice terbit, struk bisa dibagikan ke pelanggan.

**D. Pengeluaran barang non-servis**
1. Buka halaman Stok → "Barang Keluar".
2. Pilih barang, isi jumlah dan alasan (rusak/hilang/retur).
3. Simpan → stok berkurang dengan catatan alasan.

**E. Saat internet putus (masih bisa jualan)**
1. Kasir tetap dipakai seperti biasa; data yang dibutuhkan sudah ada salinannya di HP.
2. Transaksi yang disimpan masuk **antrean** dan layar menampilkan tanda "menunggu terkirim".
3. Begitu internet kembali, antrean terkirim otomatis; nomor invoice final muncul dan stok cloud menyesuaikan.

**F. Cek kondisi toko**
1. Buka Dashboard (beranda) → langsung terlihat **grafik penjualan 7 hari terakhir** dan angka hari ini; ketuk salah satu batang grafik untuk lihat rincian hari itu, ganti periode ke 30 hari atau bulan ini bila perlu.
2. Lihat juga daftar **stok minim** di bawah grafik.
3. Tindak lanjuti daftar stok minim dengan membuat catatan restok.

**G. Evaluasi bulanan**
1. Buka Laporan → pilih periode → lihat laporan laba kotor dan laporan stok.
2. Ekspor bila perlu diarsipkan.

**H. Atur profil**
1. Buka menu **Profil** → ubah nama, email, nomor HP, dan foto profil (ambil dari kamera atau galeri).
2. Bila perlu, tekan "Ganti kata sandi" → isi kata sandi lama, kata sandi baru, lalu ulangi → tersimpan.
3. Perubahan langsung tampil di halaman utama; setelah email atau kata sandi diganti, aplikasi meminta masuk ulang sekali.

## 5. Architecture

Secara ringkas: **aplikasi Expo** di HP berkomunikasi lewat **REST API yang berjalan di Cloudflare Workers**, menyimpan data ke **Cloudflare D1** (database SQL) dan file gambar ke **Cloudflare R2**. Pengenalan tipe HP dikerjakan di cloud oleh **Workers AI** dengan dua petunjuk: **kode model** yang tercetak di punggung HP (penentu utama), dan **ciri fisik punggung** — bentuk & posisi modul kamera, susunan lensa, lebar modul, posisi flash, dan posisi sensor sidik jari — sebagai penentu kedua bila kode tidak terbaca. Kandidat akhir diverifikasi ke **foto referensi HP populer yang tersimpan di R2**.

**Semua data tinggal di Cloudflare.** Tidak ada server, database, atau folder file di komputer toko, dan tidak ada VPS. Di HP boleh ada salinan lokal (cache) supaya aplikasi cepat dan tetap jalan saat sinyal jelek — semuanya hanya salinan dari cloud dan bisa dibangun ulang kapan saja.

```mermaid
flowchart LR
  subgraph HP["Aplikasi HP (Expo)"]
    UI["Layar: Stok, Kasir, Kamera, Laporan"]
    CAM["Kamera & kompresi foto"]
    LOC["Salinan lokal (cache) + antrean offline"]
  end

  subgraph CFL["Cloudflare — paket gratis"]
    W["Workers: REST API + Auth"]
    AI["Workers AI: baca kode model + ciri punggung (kamera, flash, sidik jari)"]
    DB[("D1: database SQL")]
    R2[("R2: foto pindai + foto referensi HP populer")]
  end

  UI -->|HTTPS| W
  CAM -->|HTTPS| W
  LOC -->|kirim antrean| W
  W --> DB
  W --> AI
  AI --> W
  W --> R2
```

**Alur utama: pindai HP → tampilkan sparepart cocok**

```mermaid
sequenceDiagram
  actor U as Pemilik/Teknisi
  participant A as Aplikasi Expo
  participant W as Cloudflare Workers (API)
  participant AI as Workers AI (vision)
  participant D as Cloudflare D1
  participant R as Cloudflare R2

  U->>A: Buka Kasir, tekan "Pindai HP"
  A->>A: Ambil foto punggung HP (modul kamera + kode model masuk bingkai)
  A->>W: Kirim foto + token login
  W->>R: Simpan file foto (bucket privat)
  W->>AI: Kirim foto: baca kode model + ciri modul kamera
  AI-->>W: kode model, jumlah lensa, bentuk & posisi modul, lebar modul, posisi flash, posisi sidik jari
  W->>D: Cari kode model di katalog (persis / mirip)
  alt Kode model ditemukan
    D-->>W: Tipe HP (keyakinan tinggi, tanpa panggilan AI kedua)
  else Kode tidak terbaca / belum ada di katalog
    W->>D: Cocokkan ciri modul kamera ke katalog
    D-->>W: 2-3 kandidat + skor kemiripan kamera
    W->>R: Ambil foto referensi kandidat
    W->>AI: Bandingkan foto pindai vs foto referensi
    AI-->>W: Tipe HP final + keyakinan
  end
  opt Masih ragu (2 kandidat atau lebih sama-sama mungkin)
    W->>D: Ambil ciri yang membedakan kandidat teratas
    W-->>A: 1-3 pertanyaan penentu + pilihan jawaban
    A-->>U: Tanya: "Ada sensor sidik jari di punggung?" / "Modul kameranya bulat atau kotak?"
    U->>A: Ketuk jawaban (atau lewati)
    A->>W: Kirim jawaban
    W->>D: Saring kandidat sampai tinggal satu
    W->>D: Simpan jawaban sebagai konfirmasi ciri model
  end
  W->>D: Ambil sparepart kompatibel + sisa stok
  D-->>W: Daftar sparepart
  W-->>A: Tipe HP + keyakinan + alasan + daftar sparepart
  A-->>U: Tampilkan tipe HP & daftar sparepart
  alt Hasil salah / ragu → tekan "Bukan ini"
    U->>A: Tekan "Bukan ini", pilih tipe HP yang benar / ketik kode model
    A->>W: Kirim koreksi tipe HP
    W->>D: Simpan log pindai + pasangan salah→benar
    W->>D: Perbaiki pemetaan kode model + turunkan skor kandidat yang ditolak
    W->>R: Simpan foto sebagai foto referensi berlabel model yang benar
    W-->>A: "Koreksi tersimpan — pindaian berikutnya sudah belajar"
  else Hasil benar
    U->>A: Pilih sparepart → masuk keranjang
    A->>W: Simpan transaksi (kode unik dari HP)
    W->>D: Kurangi stok + catat mutasi + buat invoice
    W-->>A: Nomor invoice & struktur
  end
```

**Catatan arsitektur penting**

- **Cloudflare memegang semua data.** API di Workers, database di D1 (SQLite), foto di R2 (bucket privat). Aplikasi Expo hanya memegang salinan lokal dan antrean; tidak ada data yang "hanya ada di HP".
- **Semua pengurangan stok hanya dilakukan di Worker**, dalam satu transaksi D1, supaya stok tidak pernah dobel/negatif walau dua permintaan datang bersamaan, dan walau transaksi dikirim dari antrean offline.
- **Antrean offline aman dari dobel catat:** setiap transaksi membawa `client_uuid` dari HP; Worker menolak/menganggap sudah ada bila kode itu pernah tersimpan.
- **Katalog referensi HP populer disiapkan sebagai data awal** (seed): daftar model + **kode model** + **ciri fisik punggung** (jumlah lensa, susunan, bentuk & posisi modul, lebar modul relatif terhadap bodi, posisi flash, posisi sensor sidik jari) ada di D1, fotonya di R2 — diunggah sekali lewat skrip seed (`wrangler d1 execute` + `wrangler r2 object put`). Katalog inilah yang membuat pengenalan akurat tanpa pelatihan khusus.
- **Pengenalan bertumpu pada kode model lebih dulu.** Satu panggilan Workers AI membaca tulisan kode model di punggung HP (mis. `SM-A125F`, `M2101K7AG`, `CPH2185`) lalu kode itu dicocokkan ke tabel `phone_model_codes`; cocok persis berarti tipe HP langsung pasti, cocok sebagian (kode terbaca tidak lengkap/salah ketik) dipakai sebagai kandidat.
- **Bila kode tidak terbaca, ciri fisik punggung yang menentukan:** **jumlah lensa & susunannya** (2 sejajar, 3 segitiga, 4 kotak, dst.), **bentuk modul kamera** (kotak / persegi panjang / bulat / pil), **posisi modul** di punggung HP (pojok kiri atas, tengah atas, kanan atas, tengah), **lebar modul** relatif terhadap lebar bodi, **posisi flash** (di dalam modul, samping kanan/kiri, atas, atau bawah modul), dan **posisi sensor sidik jari** bila ada di punggung (di dalam modul kamera, tengah atas, tengah punggung, samping modul; atau "tidak ada di punggung" karena sensornya di layar/samping). Semua diukur sebagai **perbandingan** terhadap bodi HP di foto yang sama, jadi tidak terpengaruh jarak atau zoom. Tiap ciri berbobot — posisi sensor sidik jari dan bentuk/posisi modul paling pembeda, jumlah lensa berikutnya. Skor tertinggi dari katalog jadi tebakan; 2–3 kandidat terdekat diputus dengan membandingkan foto ke foto referensi di R2.
- **Model tidak boleh dikarang:** hasil akhir selalu salah satu tipe HP yang ada di katalog.
- **Bertanya lebih baik daripada menebak.** Bila skor 2 kandidat teratas berdekatan atau keyakinan di bawah ambang, Worker menyusun **pertanyaan penentu** dari ciri yang nilainya **berbeda di antara kandidat** (posisi sensor sidik jari, bentuk/posisi modul kamera, posisi flash, jumlah lensa) — dipilih yang paling membagi kandidat, maksimal 1–3 pertanyaan, selalu **pilihan ganda** (1 ketukan) dan boleh dilewati. Jawaban disimpan di `scan_clarifications` dan ditulis balik sebagai **konfirmasi ciri model** di `catalog_attribute_confirmations`, sehingga kandidat menyempit ke satu model dan pertanyaan serupa tidak ditanya lagi. Pertanyaan yang jawabannya tidak mengubah hasil tidak ditanyakan (hemat kuota: tanpa panggilan AI tambahan, hanya perbandingan data di D1).
- **Pembelajaran dari koreksi ("Bukan ini") tanpa melatih ulang model AI.** Setiap penekanan "Bukan ini" menyimpan empat hal: (1) pasangan `salah → benar` di `scan_corrections`; (2) foto pindai sebagai foto referensi berlabel (`phone_model_photos.source = correction`) di R2; (3) perbaikan pemetaan `phone_model_codes` bila kode yang terbaca ternyata milik model lain; (4) tambahan hitungan di `model_confusions` (berapa kali model A disalah-tebak sebagai B). Saat memeringkat kandidat: kandidat yang pernah ditolak untuk ciri kamera/kode serupa **diturunkan skornya**, model yang benar **dinaikkan**, dan bila pasangan A↔B sering tertukar layar pindai menampilkan **pilihan "A atau B"** alih-alih satu tebakan. Keyakinan tiap model juga disesuaikan dengan `correction_count`-nya.
- **Semua pembelajaran berbasis data** (koreksi + foto referensi), bukan fine-tuning model AI: tidak ada pelatihan ulang, tidak ada biaya tambahan, dan efeknya langsung terasa pada pindaian berikutnya.
- **Kode model juga bisa diketik manual** di layar pindai (mis. `SM-A125F`) untuk langsung lompat ke tipe HP-nya; kode yang belum terdaftar ditawarkan untuk menambah model baru.
- **Hemat kuota gratis:** foto dikompres sebelum dikirim, **satu panggilan AI per foto** sudah memuat pembacaan kode model sekaligus ciri modul kamera, dan bila kode model langsung cocok tidak ada panggilan kedua. Hasil pengenalan per foto disimpan di `scan_logs` sehingga foto yang sama tidak dikirim ulang ke Workers AI, dan tiap layar memakai sedikit permintaan (daftar + pencarian dilakukan di server, hasilnya di-cache di HP).
- **Grafik beranda hemat kuota:** semua angka grafik (penjualan 7/30 hari, komposisi jasa vs sparepart, sparepart terlaris, stok minim) dihitung di Worker dalam **satu endpoint ringkasan** (`GET /dashboard/summary?period=7d|30d|month`) memakai agregasi SQL di D1 atas index `transactions(created_at)` — bukan menarik semua transaksi ke HP. Hasilnya di-cache lokal agar beranda langsung tampil walau sinyal jelek, dan diperbarui saat data berubah.
- **Impor sparepart dikerjakan di Worker, bukan di HP.** File CSV/Excel diunggah ke endpoint impor, di-parse di server (pemisah `;` atau `,`, encoding UTF-8), lalu **dipetakan ke kolom baku** (Toko, SKU, Nama, Kategori, Merek HP, Merek Part, Stok, Menipis ≤, Aman ≥, Modal, Jual); `Margin` dan `Status` di file **diabaikan** karena dihitung ulang (margin = Jual − Modal; status = Habis/Menipis/Aman dari Stok vs kedua ambang). Baris ditulis per-batch dengan `INSERT … ON CONFLICT(sku) DO UPDATE` agar tidak menggandakan barang, dan ringkasannya dicatat di `sparepart_import_batches`. Nama barang disimpan **utuh** (tidak dipotong) karena berisi daftar tipe HP; turunan seperti merek HP, merek part, dan kode pemasok diambil sebagai field terpisah.
- **Ekstrak kompatibilitas juga di server:** daftar tipe HP di dalam nama barang (dipisah "/") dicocokkan ke `phone_models`/`phone_model_codes` yang ada, lalu hasilnya dikembalikan sebagai **usulan** untuk disetujui pemilik — tidak ada yang ditulis otomatis tanpa pratinjau.
- **Satu deployment, tanpa VPS dan tanpa Docker:** API, database, dan penyimpanan foto diterbitkan dengan `wrangler deploy` dari akun Cloudflare pemilik toko.

## 6. Database Schema

**Catatan implementasi:** seluruh tabel di bawah ini dibuat di **Cloudflare D1 (SQLite)**. Pemetaan tipe: `uuid` → `text` (berisi UUID), `timestamp` → `text` (format ISO-8601), `boolean` → `integer` (0/1), `numeric` → `integer` rupiah tanpa desimal. Tidak ada kolom vektor — pengenalan tipe HP memakai **kode model** (`phone_model_codes`) dan **ciri fisik punggung** (kolom `camera_*`, `flash_position`, `fingerprint_position` di `phone_models`) yang dibaca Workers AI dari foto di R2; hasilnya dicatat di `scan_logs`.

**users** — akun pengguna aplikasi (pemilik, dan nanti teknisi) + profilnya
- `id` (uuid, primary key)
- `name` (text) — nama
- `email` (text, unique) — untuk login
- `password_hash` (text) — kata sandi terenkripsi
- `role` (text) — `owner` | `technician`
- `phone` (text, nullable) — nomor HP pengguna
- `avatar_key` (text, nullable) — kunci objek foto profil di R2 (bucket privat)
- `password_updated_at` (timestamp, nullable) — kapan kata sandi terakhir diganti (sesi lama diminta masuk ulang)
- `is_active` (boolean)
- `created_at`, `updated_at` (timestamp)

**phone_models** — master tipe HP (termasuk katalog referensi HP populer Indonesia) + ciri fisik punggung
- `id` (uuid, primary key)
- `brand` (text) — merek, mis. Samsung
- `model_name` (text) — mis. Galaxy A12
- `release_year` (integer, nullable)
- `is_popular_id` (boolean) — termasuk katalog awal HP populer di Indonesia
- `seed_key` (text, nullable, unique) — kode stabil dari katalog pusat, mis. `samsung-galaxy-a12`, agar pembaruan katalog tidak menggandakan model
- `camera_count` (integer) — jumlah lensa di punggung HP
- `camera_layout` (text) — susunan lensa, mis. `2-sejajar`, `3-segitiga`, `4-kotak`
- `camera_shape` (text) — bentuk modul: `kotak`, `persegi_panjang`, `bulat`, `pil`
- `camera_position` (text) — posisi modul: `kiri_atas`, `tengah_atas`, `kanan_atas`, `tengah`
- `camera_module_width_ratio` (numeric) — lebar modul kamera dibagi lebar bodi HP (0–1), diukur dari foto
- `flash_position` (text, nullable) — posisi flash: `dalam_modul` | `samping_kanan` | `samping_kiri` | `atas_modul` | `bawah_modul`
- `has_back_fingerprint_sensor` (boolean, default false) — ada sensor sidik jari di punggung HP
- `fingerprint_position` (text, nullable) — posisi sensor sidik jari di punggung: `dalam_modul_kamera` | `tengah_atas` | `tengah_punggung` | `samping_modul` | `tidak_ada`
- `correction_count` (integer, default 0) — berapa kali model ini dikoreksi pemilik; dipakai menyesuaikan tingkat keyakinan
- `notes` (text, nullable)
- `created_at` (timestamp)

**phone_model_codes** — kode model tiap tipe HP (petunjuk utama pengenalan; satu model bisa punya beberapa kode/varian)
- `id` (uuid, primary key)
- `phone_model_id` (uuid, FK → phone_models.id)
- `code` (text, unique) — kode model huruf besar tanpa spasi, mis. `SM-A125F`, `M2101K7AG`, `CPH2185`
- `code_note` (text, nullable) — keterangan varian/region, mis. "versi 4G", "DS"
- `source` (text) — `seed` | `manual` | `correction` (kode yang diperbaiki dari koreksi)
- `created_at` (timestamp)

**phone_model_photos** — foto referensi bagian belakang tiap tipe HP (pustaka pembanding pengenalan)
- `id` (uuid, primary key)
- `phone_model_id` (uuid, FK → phone_models.id)
- `image_key` (text) — kunci objek di bucket R2 (bukan URL publik)
- `caption` (text, nullable) — catatan ciri foto (mis. "kamera 3 lensa, warna hitam")
- `is_primary` (boolean) — foto utama yang dipakai tampil di daftar
- `source` (text) — `seed` | `scan` | `manual` | `correction` (foto hasil koreksi "Bukan ini")
- `width`, `height` (integer, nullable)
- `created_at` (timestamp)

**spareparts** — master sparepart & stok berjalan (kolom mengikuti spreadsheet pemilik)
- `id` (uuid, primary key)
- `shop` (text, nullable) — nama toko/cabang, dari kolom "Toko" (mis. "Kyy"); default dari Pengaturan Toko
- `sku` (text, unique) — kode barang, mis. `SKU-075` (kunci saat impor)
- `name` (text) — nama barang utuh, mis. "TOMBOL ON OFF VOL OPPO A3S CPH 1853/REALME 2/REALME C1 BLACK"
- `category` (text) — LCD, Tombol Luar, Fleksibel, Papan Cas, baterai, konektor, IC, casing, aksesoris, lain
- `phone_brands` (text, nullable) — merek HP yang cocok, bebas isi, mis. `Oppo / Realme`, `Infinix / itel / Tecno`
- `part_brand` (text, nullable) — merek/kualitas part, mis. `ORI Super`, `Black Meetoo`, `OG Super`
- `supplier_code` (text, nullable) — kode angka pemasok di ujung nama barang, mis. `42639`
- `cost_price` (numeric) — harga modal
- `sell_price` (numeric, default 0) — harga jual; `0` berarti **belum diisi** (ditandai di daftar, bukan dianggap rugi)
- `margin` (numeric) — dihitung otomatis saat simpan: `sell_price − cost_price`
- `stock_qty` (integer, default 0) — stok saat ini (dijaga tidak negatif)
- `low_stock_threshold` (integer, default 1) — kolom "Menipis ≤"
- `safe_stock_threshold` (integer, default 2) — kolom "Aman ≥"
- `stock_status` (text) — dihitung otomatis: `habis` (stok 0) | `menipis` (stok ≤ low_stock_threshold) | `aman` (stok ≥ safe_stock_threshold)
- `shelf_location` (text, nullable) — lokasi rak
- `is_active` (boolean)
- `created_at`, `updated_at` (timestamp)

**sparepart_compatibility** — penghubung sparepart ↔ tipe HP
- `id` (uuid, primary key)
- `sparepart_id` (uuid, FK → spareparts.id)
- `phone_model_id` (uuid, FK → phone_models.id)
- `note` (text, nullable) — mis. "versi 4G saja"
- `created_at` (timestamp)
- *(pasangan sparepart_id + phone_model_id unik)*

**sparepart_import_batches** — riwayat impor sparepart dari CSV/Excel
- `id` (uuid, primary key)
- `file_name` (text) — nama file yang diunggah
- `total_rows` (integer) — jumlah baris terbaca
- `created_count` (integer) — barang baru yang dibuat
- `updated_count` (integer) — barang lama yang diperbarui (SKU sama)
- `skipped_count` (integer) — baris dilewati karena bermasalah
- `error_summary` (text, nullable) — JSON ringkasan baris bermasalah (nomor baris + alasannya)
- `user_id` (uuid, FK → users.id)
- `created_at` (timestamp)

**stock_movements** — kartu stok / semua pergerakan barang
- `id` (uuid, primary key)
- `sparepart_id` (uuid, FK → spareparts.id)
- `movement_type` (text) — `in` | `out` | `adjust` | `return`
- `qty` (integer) — jumlah (positif)
- `unit_cost` (numeric, nullable) — harga modal saat masuk
- `unit_price` (numeric, nullable) — harga jual saat keluar
- `reason` (text, nullable) — rusak, hilang, retur, stok awal, koreksi
- `reference_type` (text, nullable) — `transaction` | `manual` | `adjustment`
- `reference_id` (uuid, nullable) — id transaksi/penyesuaian terkait
- `user_id` (uuid, FK → users.id) — siapa yang mencatat
- `note` (text, nullable)
- `created_at` (timestamp)

**service_catalog** — daftar jasa servis & tarifnya
- `id` (uuid, primary key)
- `name` (text) — mis. "Ganti LCD"
- `default_price` (numeric)
- `estimated_minutes` (integer, nullable)
- `is_active` (boolean)
- `created_at` (timestamp)

**customers** — data pelanggan sederhana
- `id` (uuid, primary key)
- `name` (text)
- `phone_number` (text, nullable)
- `note` (text, nullable)
- `created_at` (timestamp)

**transactions** — nota servis / transaksi kasir
- `id` (uuid, primary key)
- `invoice_no` (text, unique) — mis. `INV-20250115-0007`
- `client_uuid` (text, unique) — kode dari HP, mencegah transaksi antrean tercatat dua kali
- `customer_id` (uuid, FK → customers.id, nullable)
- `technician_id` (uuid, FK → users.id, nullable)
- `phone_model_id` (uuid, FK → phone_models.id, nullable) — tipe HP yang diservis
- `device_identifier` (text, nullable) — IMEI/no seri
- `complaint` (text, nullable) — keluhan pelanggan
- `status` (text) — `unpaid` | `paid` | `cancelled`
- `subtotal_parts` (numeric) — total sparepart
- `subtotal_services` (numeric) — total jasa
- `discount` (numeric, default 0)
- `total` (numeric)
- `payment_method` (text, nullable) — `cash` | `transfer` | `qris`
- `paid_amount` (numeric, nullable)
- `change_amount` (numeric, nullable)
- `scan_log_id` (uuid, FK → scan_logs.id, nullable) — hasil pindai yang dipakai
- `note` (text, nullable)
- `created_at`, `paid_at` (timestamp)

**transaction_items** — rincian item dalam satu transaksi
- `id` (uuid, primary key)
- `transaction_id` (uuid, FK → transactions.id)
- `item_type` (text) — `sparepart` | `service`
- `sparepart_id` (uuid, FK → spareparts.id, nullable)
- `service_catalog_id` (uuid, FK → service_catalog.id, nullable)
- `item_name` (text) — salinan nama saat transaksi (agar tidak berubah)
- `qty` (integer, default 1)
- `unit_price` (numeric) — harga jual saat transaksi
- `unit_cost` (numeric, nullable) — modal saat transaksi (untuk hitung laba)
- `line_total` (numeric)

**scan_logs** — riwayat pemindaian kamera & hasil koreksi
- `id` (uuid, primary key)
- `image_key` (text) — kunci objek foto pindai di R2
- `photo_hash` (text, nullable) — sidik jari file, agar foto yang sama tidak dikirim ulang ke Workers AI
- `detected_code` (text, nullable) — kode model yang terbaca kamera, mis. `SM-A125F`
- `code_match` (text, nullable) — hasil pencocokan kode: `exact` | `partial` | `none`
- `camera_features` (text, nullable) — JSON ciri punggung yang terdeteksi (jumlah lensa, susunan, bentuk & posisi modul, lebar modul, posisi flash, posisi sensor sidik jari)
- `match_method` (text) — cara tipe HP ditentukan: `code` | `camera` | `manual`
- `layout_score` (numeric, nullable) — skor kemiripan ciri punggung berbobot (kamera + flash + sidik jari) 0–1
- `predicted_model_id` (uuid, FK → phone_models.id, nullable) — dugaan sistem
- `matched_photo_id` (uuid, FK → phone_model_photos.id, nullable) — foto referensi yang paling mirip
- `confidence` (numeric, nullable) — tingkat keyakinan 0–1
- `candidates` (text, nullable) — JSON 3 kandidat teratas beserta skornya
- `confirmed_model_id` (uuid, FK → phone_models.id, nullable) — tipe HP yang akhirnya dipakai
- `is_corrected` (boolean, default false) — apakah dikoreksi manual
- `user_id` (uuid, FK → users.id)
- `created_at` (timestamp)

**scan_corrections** — catatan pembelajaran dari tombol "Bukan ini" (pasangan salah → benar)
- `id` (uuid, primary key)
- `scan_log_id` (uuid, FK → scan_logs.id)
- `wrong_model_id` (uuid, FK → phone_models.id, nullable) — model yang ditolak pengguna
- `correct_model_id` (uuid, FK → phone_models.id) — model yang dipilih pengguna sebagai yang benar
- `detected_code` (text, nullable) — kode model yang terbaca saat itu
- `correct_code` (text, nullable) — kode model yang benar (bila diketik/diperbaiki pengguna)
- `camera_features` (text, nullable) — JSON ciri kamera saat koreksi, untuk mencocokkan "foto serupa" di kemudian hari
- `photo_hash` (text, nullable) — sidik jari foto yang dikoreksi
- `applied` (boolean, default true) — koreksi sudah dipakai untuk pembelajaran pemindaian berikutnya
- `user_id` (uuid, FK → users.id)
- `created_at` (timestamp)

**scan_clarifications** — pertanyaan penentu yang diajukan saat pindai ragu + jawaban pengguna
- `id` (uuid, primary key)
- `scan_log_id` (uuid, FK → scan_logs.id)
- `question_key` (text) — ciri yang ditanyakan, mis. `fingerprint_position` | `camera_shape` | `camera_count` | `flash_position`
- `question_text` (text) — teks pertanyaan yang ditampilkan
- `options` (text) — JSON pilihan jawaban yang ditampilkan
- `answer` (text, nullable) — jawaban pengguna; null bila dilewati
- `candidates_before` (text, nullable) — JSON kandidat sebelum pertanyaan
- `candidates_after` (text, nullable) — JSON kandidat sesudah pertanyaan
- `decided` (boolean, default false) — apakah jawaban ini menentukan tipe HP
- `created_at` (timestamp)

**catalog_attribute_confirmations** — konfirmasi ciri model dari jawaban pengguna (membuat katalog makin yakin, pertanyaan tidak diulang)
- `id` (uuid, primary key)
- `phone_model_id` (uuid, FK → phone_models.id)
- `attribute_key` (text) — mis. `fingerprint_position`, `camera_shape`, `flash_position`, `camera_count`
- `value` (text) — nilai ciri yang dikonfirmasi, mis. `tengah_punggung`
- `confirmed_count` (integer, default 1) — berapa kali dikonfirmasi
- `disputed_count` (integer, default 0) — berapa kali jawaban bertentangan dengan nilai ini (penanda ciri katalog perlu dicek)
- `last_confirmed_at` (timestamp)
- `created_at` (timestamp)
- *(pasangan phone_model_id + attribute_key + value unik)*

**model_confusions** — tabel "model mana sering tertukar dengan model mana" (dasar penurunan skor kandidat yang pernah ditolak)
- `id` (uuid, primary key)
- `wrong_model_id` (uuid, FK → phone_models.id) — model yang ditebak sistem
- `correct_model_id` (uuid, FK → phone_models.id) — model yang sebenarnya
- `wrong_count` (integer, default 1) — berapa kali pasangan ini tertukar
- `last_detected_code` (text, nullable) — kode terakhir yang terlihat saat tertukar
- `last_camera_features` (text, nullable) — JSON ciri kamera terakhir saat tertukar
- `updated_at` (timestamp)
- *(pasangan wrong_model_id + correct_model_id unik)*

**app_settings** — pengaturan toko (satu baris konfigurasi)
- `id` (uuid, primary key)
- `shop_name` (text)
- `shop_address` (text, nullable)
- `shop_phone` (text, nullable)
- `receipt_footer` (text, nullable)
- `low_stock_reminder` (boolean, default true)

**catatan_index & tipografi D1**
- Index: `spareparts(sku)` unik, `spareparts(category, stock_status)`, `spareparts(part_brand)`, `sparepart_compatibility(sparepart_id, phone_model_id)` unik, `stock_movements(sparepart_id, created_at)`, `phone_model_photos(phone_model_id)`, `phone_models(brand, model_name)`, `phone_models(camera_count, camera_shape)`, `phone_model_codes(code)` unik, `phone_model_codes(phone_model_id)`, `transactions(created_at)`, `transactions(client_uuid)` unik, `scan_logs(created_at)`, `scan_corrections(scan_log_id)`, `scan_corrections(correct_model_id)`, `model_confusions(wrong_model_id, correct_model_id)` unik, `scan_clarifications(scan_log_id)`, `scan_clarifications(question_key)`, `catalog_attribute_confirmations(phone_model_id, attribute_key)`.
- Pencarian nama sparepart/tipe HP memakai `LIKE` + index; tidak ada pencarian vektor.

```mermaid
erDiagram
  USERS ||--o{ STOCK_MOVEMENTS : "mencatat"
  USERS ||--o{ TRANSACTIONS : "menangani"
  USERS ||--o{ SCAN_LOGS : "melakukan"

  PHONE_MODELS ||--o{ PHONE_MODEL_PHOTOS : "punya foto"
  PHONE_MODELS ||--o{ PHONE_MODEL_CODES : "punya kode model"
  PHONE_MODELS ||--o{ SPAREPART_COMPATIBILITY : "cocok dengan"
  PHONE_MODELS ||--o{ TRANSACTIONS : "tipe HP diservis"
  PHONE_MODELS ||--o{ SCAN_LOGS : "hasil pindai"
  PHONE_MODEL_PHOTOS ||--o{ SCAN_LOGS : "jadi pembanding"
  SCAN_LOGS ||--o| SCAN_CORRECTIONS : "dikoreksi lewat"
  SCAN_LOGS ||--o{ SCAN_CLARIFICATIONS : "ditanya balik"
  PHONE_MODELS ||--o{ CATALOG_ATTRIBUTE_CONFIRMATIONS : "ciri terkonfirmasi"
  PHONE_MODELS ||--o{ SCAN_CORRECTIONS : "jadi model benar"
  PHONE_MODELS ||--o{ MODEL_CONFUSIONS : "sering tertukar"

  SPAREPARTS ||--o{ SPAREPART_COMPATIBILITY : "cocok untuk"
  SPAREPARTS ||--o{ STOCK_MOVEMENTS : "bergerak"
  SPAREPARTS ||--o{ TRANSACTION_ITEMS : "dijual di"

  SERVICE_CATALOG ||--o{ TRANSACTION_ITEMS : "dijual di"

  CUSTOMERS ||--o{ TRANSACTIONS : "melakukan"
  TRANSACTIONS ||--o{ TRANSACTION_ITEMS : "berisi"
  TRANSACTIONS ||--o| SCAN_LOGS : "memakai hasil pindai"

  USERS {
    text id PK
    text name
    text email
    text password_hash
    text role
    text phone
    text avatar_key
    integer is_active
  }
  PHONE_MODELS {
    text id PK
    text brand
    text model_name
    integer release_year
    integer is_popular_id
    text seed_key
    integer camera_count
    text camera_shape
    text camera_position
    integer camera_module_width_ratio
    text flash_position
    integer has_back_fingerprint_sensor
    text fingerprint_position
  }
  PHONE_MODEL_CODES {
    text id PK
    text phone_model_id FK
    text code
  }
  PHONE_MODEL_PHOTOS {
    text id PK
    text phone_model_id FK
    text image_key
    text caption
    integer is_primary
    text source
  }
  SPAREPARTS {
    text id PK
    text shop
    text sku
    text name
    text category
    text phone_brands
    text part_brand
    text supplier_code
    integer cost_price
    integer sell_price
    integer margin
    integer stock_qty
    integer low_stock_threshold
    integer safe_stock_threshold
    text stock_status
  }
  SPAREPART_COMPATIBILITY {
    text id PK
    text sparepart_id FK
    text phone_model_id FK
  }
  STOCK_MOVEMENTS {
    text id PK
    text sparepart_id FK
    text user_id FK
    text movement_type
    integer qty
    text reference_type
    text reference_id
    text created_at
  }
  SERVICE_CATALOG {
    text id PK
    text name
    integer default_price
  }
  CUSTOMERS {
    text id PK
    text name
    text phone_number
  }
  TRANSACTIONS {
    text id PK
    text invoice_no
    text client_uuid
    text customer_id FK
    text technician_id FK
    text phone_model_id FK
    text status
    integer total
    text payment_method
    text created_at
  }
  TRANSACTION_ITEMS {
    text id PK
    text transaction_id FK
    text sparepart_id FK
    text service_catalog_id FK
    text item_type
    integer qty
    integer unit_price
    integer line_total
  }
  SCAN_LOGS {
    text id PK
    text detected_code
    text code_match
    text match_method
    text predicted_model_id FK
    text confirmed_model_id FK
    text matched_photo_id FK
    text user_id FK
    text image_key
    integer confidence
    integer is_corrected
  }
  SCAN_CORRECTIONS {
    text id PK
    text scan_log_id FK
    text wrong_model_id FK
    text correct_model_id FK
    text detected_code
    text correct_code
    text photo_hash
    integer applied
  }
  SCAN_CLARIFICATIONS {
    text id PK
    text scan_log_id FK
    text question_key
    text answer
    integer decided
  }
  CATALOG_ATTRIBUTE_CONFIRMATIONS {
    text id PK
    text phone_model_id FK
    text attribute_key
    text value
    integer confirmed_count
  }
  MODEL_CONFUSIONS {
    text id PK
    text wrong_model_id FK
    text correct_model_id FK
    integer wrong_count
  }
```

## 7. Tech Stack

Sisi aplikasi HP memakai template **"Starter Mobile" v0.1.0 (NgodingPakeAI)** — kerangka **Expo (React Native) + TypeScript** yang sudah siap jalan di perangkat nyata. Bagian backend template (**Express + PostgreSQL + Docker**) **diganti** ke layanan Cloudflare yang gratis, karena seluruh data harus disimpan di Cloudflare dan tidak di PC. Gaya REST API-nya dipertahankan (endpoint JSON yang sama), jadi seluruh fitur di bab 3 tidak berubah.

**Rincian stack**

| Lapisan | Teknologi | Kegunaan |
|---|---|---|
| Aplikasi HP | **Expo (React Native)** + TypeScript | Semua layar: beranda, stok, kasir, kamera, laporan, profil. Navigasi & routing mengikuti template. |
| Nama & identitas aplikasi | **Logix** — package name Android / bundle id iOS **`com.logix.kyy`**, slug Expo `logix` | Nama yang tampil di HP (di bawah ikon & judul layar) dan identitas aplikasi saat dibangun/dipasang di Android & iOS. |
| Tema & design system | Token desain di `src/theme/tokens.ts` (warna gelap + aksen cyan, tipografi, spacing, radius, elevasi) | Satu bahasa visual "Logix HUD" di semua layar — rincian di bab 8. |
| Kamera | **expo-camera** (dan pemilih gambar untuk foto referensi) | Mengambil foto bagian belakang HP, kompresi sebelum dikirim. |
| Simpanan lokal di HP | SQLite/AsyncStorage (sesuai template) | **Salinan** data master, stok, dan daftar tipe HP + **antrean transaksi offline**; sumber kebenaran tetap cloud. |
| Backend / API | **Cloudflare Workers** + TypeScript (router ringan, mis. Hono) | REST API: auth, stok, transaksi, katalog, pengenalan HP, laporan, ringkasan beranda. |
| Database | **Cloudflare D1** (SQLite) | Semua tabel di bab 6: data master, transaksi, mutasi stok, log pindai, katalog referensi HP. |
| Penyimpanan foto | **Cloudflare R2** (bucket privat, tautan sementara) | Foto HP hasil pindai + **pustaka foto referensi HP populer Indonesia** + foto profil. |
| Pengenalan tipe HP | **Cloudflare Workers AI** (model penglihatan, kuota gratis) | Membaca **kode model** di punggung HP + mengukur **ciri fisik punggung** (jumlah lensa, bentuk & posisi modul kamera, lebar modul, **posisi flash**, **posisi sensor sidik jari**), lalu dicocokkan ke katalog toko; kandidat mirip diverifikasi ke foto referensi. |
| Pertanyaan penentu saat ragu | Logika di **Worker** (bandingkan ciri kandidat di D1) + jawaban pilihan ganda di aplikasi Expo | Menyusun 1–3 pertanyaan dari ciri yang paling membedakan kandidat, lalu menyempitkan hasil; tanpa panggilan AI tambahan. |
| Pembelajaran dari koreksi | Data koreksi di **D1** (`scan_corrections`, `model_confusions`) + foto referensi baru di **R2** | Koreksi "Bukan ini" dipakai untuk menaikkan/menurunkan skor kandidat, memperbaiki pemetaan kode model, dan menambah foto referensi — tanpa melatih ulang model AI, tanpa biaya. |
| Autentikasi | JWT di Worker, kata sandi di-hash | Login pemilik/teknisi, proteksi semua endpoint. |
| Deployment | **`wrangler deploy`** (Workers + D1 + R2) | Sekali perintah dari akun Cloudflare; tanpa VPS, tanpa Docker, tanpa komputer toko yang menyala. |
| Biaya operasional | **Rp 0 / bulan** | Seluruhnya di dalam paket gratis Cloudflare. |
| Laporan / ekspor | CSV dibuat di Worker | Ekspor laporan stok & laba kotor untuk diarsipkan sendiri. |
| Grafik di beranda | Pustaka grafik React Native yang **gratis** (mis. `react-native-gifted-charts` atau `victory-native`) | Menggambar grafik batang penjualan 7/30 hari, donat komposisi jasa vs sparepart, dan batang sparepart terlaris di halaman utama. |

**Yang sudah tersedia dari template (tidak direncanakan ulang)**

- Kerangka aplikasi Expo yang sudah bisa dijalankan di perangkat nyata, lengkap dengan navigasi dan komponen UI.
- Konfigurasi environment aplikasi serta pola pemanggilan API dari sisi HP.
- Pola penyimpanan lokal (SQLite/AsyncStorage) yang dipakai ulang sebagai cache dan antrean offline.
- Sistem autentikasi dan sesi pengguna (diimplementasikan ulang di Worker memakai JWT dengan kontrak yang sama).

**Aturan hosting gratis 100% Cloudflare (wajib dipatuhi saat implementasi)**

1. **Cloudflare adalah satu-satunya tempat data.** API di Workers, database di D1, foto di R2. Tidak ada server, database, atau file di PC/laptop toko, dan tidak ada VPS.
2. **Di HP hanya ada salinan.** Aplikasi boleh menyimpan cache data master/stok dan antrean transaksi di local storage/SQLite perangkat, tetapi tidak pernah menjadi sumber kebenaran: stok, nomor invoice, dan mutasi selalu ditetapkan cloud.
3. **Tanpa layanan berbayar.** Tidak ada API AI berbayar, object storage berbayar, atau hosting berbayar; jangan mengaktifkan paket berbayar Cloudflare. Pembelajaran dari koreksi **tidak boleh** memakai pelatihan ulang (fine-tuning) model AI berbayar — pembelajaran dilakukan lewat data koreksi + foto referensi di D1/R2 (retrieval), yang gratis.
4. **Batas gratis yang harus dijaga** (per akun Cloudflare): Workers **100.000 permintaan/hari**; D1 **5 GB penyimpanan (satu database maks 500 MB di paket gratis), 5 juta baris dibaca dan 100 ribu baris ditulis per hari**; R2 **10 GB penyimpanan, 1 juta operasi tulis dan 10 juta operasi baca per bulan** tanpa biaya transfer keluar; Workers AI **10.000 neuron per hari**. Rancangan harus hemat kuota: foto dikompres, hasil kenali disimpan per foto, daftar di-cache di HP, tiap layar memakai sedikit permintaan.
5. **Bila kuota gratis habis** (mis. jatah pengenalan gambar harian tercapai), aplikasi tetap jalan: pengguna memilih tipe HP manual dari katalog atau memilih dari riwayat pindai terakhir. Tidak boleh jatuh ke layanan berbayar.
6. **Katalog referensi HP populer Indonesia** disiapkan sebagai data awal (seed) di D1 + R2: sekitar **150–300 model** yang paling sering masuk ke toko servis, masing-masing 1–3 foto bagian belakang (± 100–200 KB per foto setelah dikompres, total perkiraan < 100 MB — jauh di bawah batas 10 GB R2). Tiap model wajib membawa **kode model** (boleh lebih dari satu: varian 4G/5G, DS, region) dan **ciri fisik punggung** (jumlah lensa, susunan, bentuk & posisi modul, lebar modul dibanding lebar bodi, **posisi flash**, **posisi sensor sidik jari** bila ada di punggung) — keduanya yang dipakai saat mengenali. Sumber foto harus yang boleh dipakai ulang (foto resmi produsen/foto berlisensi bebas) atau **foto yang diambil sendiri di toko**; katalog bisa ditambah dan diperbarui lewat tombol "Perbarui katalog referensi" tanpa menggandakan model (kunci `seed_key`).
7. **Domain tidak wajib.** Cukup pakai alamat bawaan Workers (`*.workers.dev`); domain kustom hanya tambahan bila pemilik sudah punya.
8. **Karena data utamanya di cloud, sediakan jalan keluar untuk data:** menu ekspor CSV berkala (stok, mutasi, transaksi) sehingga pemilik tetap punya arsip sendiri, dan antrean offline memastikan transaksi tidak hilang saat internet putus.
9. **Identitas aplikasi ditetapkan:** nama **Logix**, package name Android **`com.logix.kyy`**, bundle id iOS **`com.logix.kyy`**, slug Expo `logix`. Jangan diganti ke nama/package lain saat implementasi (mis. nama bawaan template), dan pastikan nama di konfigurasi build, nama yang tampil di HP, serta judul di layar login/struk sama-sama "Logix".

Karena kerangka aplikasi Expo sudah tersedia, implementasi cukup **langsung menambah fitur di atasnya** dalam urutan fase: mulai dari master data & stok sparepart, lalu kasir teknisi, kemudian kamera pengenal tipe HP beserta katalog referensi HP populer, dan terakhir laporan.

## 8. Tema & Gaya Visual — "Logix HUD"

Seluruh layar Logix memakai **tema gelap futuristik bergaya HUD** sesuai lembar acuan *Product UI Styleguide* yang diberikan pemilik: latar biru-hitam gelap dengan grid halus, aksen cyan menyala, garis tipis, sudut membulat, dan glow lembut pada elemen aktif. Tema ini **dikunci** untuk semua layar (beranda, stok, kasir, kamera, laporan, profil) supaya tampilan terasa satu kesatuan.

**Logo & ikon aplikasi — identitas visual Logix**

- **Logo:** ikon berbentuk **rounded square kaca (glassmorphism)** di atas latar biru-hitam gelap — isi semi-transparan gelap, tepi bercahaya dengan **gradasi cyan → ungu-lavender**, dan di dalamnya **pola jalur sirkuit PCB neon yang membentuk huruf "L"** (pad lingkaran besar di kiri atas, beberapa jalur paralel dengan belokan 45°/90°, titik via/terminal kecil, ujung jalur membesar menjadi lingkaran di kanan bawah). Jalur utamanya bergradasi cyan → biru/ungu. Nuansa sirkuit elektronik ini selaras dengan bisnis sparepart & servis HP.
- **Dipakai di:** ikon aplikasi (di bawah nama "Logix" pada launcher), **splash screen** (logo di tengah latar `#060A14`), layar login, header struk versi satu warna (hitam), dan halaman Profil / "Tentang aplikasi".
- **Ukuran & format aset** (mengikuti ketentuan Expo dan toko aplikasi): iOS **1024×1024 PNG tanpa transparansi** (sistem yang membulatkan sudutnya); Google Play **512×512 PNG**; Android **adaptive icon** — kanvas 108 dp dengan **area aman ±66% (72 dp)**, layer depan berisi ikon sirkuit, layer belakang `#060A14`, plus layer `monochrome` opsional untuk themed icon.
- **Aturan pakai:** logo dipakai tanpa teks nama di dalam ikon (nama "Logix" tampil dari konfigurasi aplikasi); jangan memotong logo sampai menyentuh tepi bingkai, jangan mengganti huruf "L" sirkuit dengan huruf lain, dan jangan menaruh logo di atas foto yang ramai (kontras turun).

**Token warna** (beberapa kode pada lembar acuan terbaca ambigu, jadi dinormalkan ke nilai final berikut dan dipakai di kode)

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `bg` | `#060A14` | latar seluruh layar |
| `surface` | `#101626` | kartu, input, panel |
| `surface-raised` | `#16203A` | bottom sheet, baris ditekan, item terpilih |
| `border` | `#24304A` | garis pemisah & tepi kartu (1 px) |
| `primary` (cyan) | `#0DE5FF` | tombol utama, ikon aktif, grafik |
| `primary-pressed` | `#0891A8` | tombol saat ditekan |
| `focus-ring` | `#7CF2FF` (cyan 60%) | cincin fokus input, sorotan bingkai pindai |
| `text` | `#E8F1FF` | teks utama |
| `text-secondary` | `#9FB0CC` | label, keterangan |
| `text-muted` | `#64748B` | placeholder, teks nonaktif |
| `success` | `#22E39A` | lunas, stok aman |
| `warning` | `#FFC24B` | stok minim |
| `danger` | `#FF5A6E` | gagal, batal, hapus |
| `on-primary` | `#04121A` | teks di atas tombol cyan |
| `accent-violet` | `#8B7BFF` | ujung gradasi jalur sirkuit logo, pasangan cyan di grafik & header aksen |
| `gradient-brand` | linear `#0DE5FF → #8B7BFF` (±135°) | tepi ikon/logo, aksen tombol utama & header opsional |

**Tipografi**

- Teks bacaan: Inter / font sistem. **Angka & label HUD: font monospace** (mis. JetBrains Mono / Roboto Mono), HURUF BESAR dengan jarak huruf ±1.2 — dipakai untuk kode model hasil pindai (`SM-A125F`), angka stok, nomor invoice, dan label status.
- Skala (ukuran / tinggi baris): Judul Besar 32/38 · Judul 26/32 · Subjudul 20/26 · Isi 15/22 · Keterangan 12/16 · Label HUD 11/14 (uppercase, tracking 1.2).
- Angka uang & jumlah stok selalu monospace dan rata kanan di daftar supaya mudah dibandingkan.

**Spacing & radius**

- Spacing kelipatan 4: 4, 8, 12, 16, 24, 32 (padding layar 16, jarak antar kartu 12).
- Radius: chip & input 8 · kartu 14 · sheet/modal 20 · tombol & pill 999 (tombol utama membulat penuh).

**Elevasi (Level 1–5)**

- Di tema gelap bayangan hampir tidak terlihat, jadi beda ketinggian ditandai **permukaan yang makin terang + border makin terang**, bukan bayangan tebal; glow cyan tipis hanya untuk elemen aktif.
- Level 1 kartu biasa → Level 3 bottom sheet → Level 5 dialog/modal di atas layar gelap.

**Komponen dasar**

- **Tombol:** utama = cyan penuh + teks gelap; sekunder = transparan + border cyan 1 px; hantu (ghost) = teks cyan; bahaya = garis/teks `danger`. Tinggi minimal 48 dp, sudut pill.
- **Input:** permukaan gelap, border 1 px, border berubah jadi `focus-ring` saat aktif, label gaya HUD di atasnya.
- **Chip:** chip filter (kategori LCD/Baterai/Casing…), chip status (Lunas / Belum Bayar / Batal), dan chip pilihan jawaban pertanyaan penentu; chip aktif = cyan 20% + teks cyan.
- **Alert:** garis kiri 3 px berwarna + ikon; stok minim = `warning`, gagal simpan = `danger`.
- **Kartu:** `surface` + border 1 px + radius 14; kartu grafik di beranda memakai header HUD kecil (judul uppercase + pilihan periode).
- **Navigasi bawah:** 5 tab (Beranda, Stok, Kasir, Pindai, Lainnya); tab aktif cyan + indikator glow halus.
- **Elemen HUD dekoratif:** grid latar opacity 4–6%, sudut bingkai (corner bracket), tick skala di layar kamera — dipakai hemat, tidak mengganggu data.
- **Layar kamera pindai:** bingkai HUD cyan dengan sudut bracket + garis scan tipis bergerak, plus teks saran "Masukkan modul kamera, flash, sidik jari, dan kode model".

**Grafik di beranda** memakai palet yang sama: batang cyan (`#0DE5FF`) untuk penjualan, garis grid `border`, donat jasa vs sparepart = cyan dan ungu-biru/teal (`#7B8CFF` / `#22E39A`), label sumbu monospace.

**Aksesibilitas & keterbacaan**

- Kontras teks minimal **4.5:1** untuk teks biasa dan **3:1** untuk teks besar (pedoman WCAG 2.2 / panduan kontras Apple), jadi cyan dipakai untuk aksen & tombol (teks di atas cyan memakai `on-primary` gelap), bukan untuk paragraf panjang di atas latar gelap.
- Glow dan warna tidak pernah jadi satu-satunya pembeda status — selalu ada ikon + teks.
- Target sentuh minimal 44–48 dp; tersedia opsi **"Kontras tinggi"** (teks lebih putih, glow dikurangi) dan menghormati pengaturan sistem "kurangi animasi / kurangi transparansi".

**Implementasi**

- Semua nilai token ada di satu file `src/theme/tokens.ts` (warna, tipografi, spacing, radius, level elevasi); layar hanya memakai token, tidak ada warna hardcode.
- Aset ikon & splash dibuat dari **satu file induk logo sirkuit 1024×1024** lalu diekspor ke ukuran yang dibutuhkan (1024 iOS tanpa transparansi, 512 Google Play, foreground + background adaptive Android, monochrome), dipasang lewat konfigurasi aplikasi (ikon & `expo-splash-screen`).
- Konfigurasi Expo: `userInterfaceStyle: "dark"`, warna splash & latar `#060A14`, status bar terang (light content).
- Glow dibuat dari border/overlay tipis, bukan blur berat, supaya ringan di HP kelas menengah dan tidak mengganggu performa kamera.
- Struk untuk pelanggan tetap versi kertas putih (hitam di atas putih) agar bisa dicetak/dibagikan, walaupun aplikasinya bertema gelap.
