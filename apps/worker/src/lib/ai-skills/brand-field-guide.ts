const BRAND_GUIDES: Record<string, string> = {
  oppo: [
    "PANDUAN FISIK KHUSUS OPPO (INDONESIA):",
    "- Bodi MELENGKUNG + SIDIK JARI BELAKANG:",
    "  * A5s / A12 / A11k / A7 / F9: 2 lensa HORIZONTAL SEJAJAR (kiri-kanan sejajar tepi atas, BUKAN vertikal!) dalam modul pil tipis kecil kiri atas + flash kanan + sidik jari bulat/oval di tengah punggung + logo 'oppo' horizontal (A12 punya pola potongan berlian/poligon kilap di punggung).",
    "  * F11 / F11 Pro: 2 lensa VERTIKAL dalam modul pil di TENGAH ATAS + flash di atas modul + sidik jari bulat tepat di bawah kamera.",
    "  * A5 2020 / A9 2020: 4 lensa VERTIKAL sempit di TENGAH ATAS + flash di samping kanan + sidik jari belakang di bawah kamera.",
    "  * A31: 3 lensa VERTIKAL dalam modul pil ramping kiri atas + flash di bawah modul + sidik jari belakang tengah.",
    "  * A15 / A15s: pulau kamera KOTAK 2x2 (3 lensa + flash) di kiri atas + sidik jari belakang tengah.",
    "  * A53 / A33: pulau persegi panjang 3 lensa vertikal di kiri atas + sidik jari belakang tengah.",
    "- Bodi MELENGKUNG + TANPA SIDIK JARI BELAKANG:",
    "  * A3s: 2 lensa HORIZONTAL modul pil kecil kiri atas, punggung polos TANPA sidik jari belakang.",
    "  * A16 (CPH2269) / A54 (CPH2239) / A55 / A74 / A92: pulau persegi panjang lebar kiri atas (3-4 lensa vertikal), USB-C, punggung polos tanpa sidik jari belakang (sidik jari tombol samping untuk A16/A54/A55/A92).",
    "  * Reno 4 / 5 / 6: modul persegi panjang rapi 4 lensa vertikal kiri atas, punggung matte/glow tanpa sidik jari belakang.",
    "- Bodi KOTAK PINGGIR RATA (flat edge, 2022-2025) + TANPA SIDIK JARI BELAKANG:",
    "  * A57 / A77s / A60 / A3 / A3x / A3 Pro 5G / A96 / A76 / A79 5G: bodi kotak rata (A96/A76 agak melengkung), 2 ring lensa besar vertikal di atas pulau PERSEGI PANJANG kilap kiri atas, sidik jari tombol samping. A5 Pro (2025): pulau KOTAK membulat 2 lensa + flash kiri atas, sidik jari samping.",
    "  * A17: bodi kotak rata, punggung bertekstur kulit/matte, 2 ring kamera besar vertikal menonjol (pil ramping), Micro-USB, sidik jari tombol samping. A17k: 1 lensa + Micro-USB + sidik jari samping. A16e/A16k: 1 lensa dalam kotak kiri atas + Micro-USB + tanpa sidik jari.",
    "  * A18 / A38 / A58: bodi kotak rata, 2 ring kamera besar vertikal di atas jalur/bingkai PIL OVAL memanjang kilap di kiri atas (bukan kotak persegi panjang!), USB-C, sidik jari tombol samping.",
    "  * A78 (4G AMOLED): bodi kotak rata, 2 ring kamera besar vertikal di jalur pil kilap kiri atas, USB-C, sidik jari DI LAYAR (in-display), bukan tombol samping.",
    "  * Reno 7 / 8 / 8 5G / 11 F / 12 5G / 13 F: bodi kotak rata (Reno 10/11/12 5G tepi melengkung), pulau persegi panjang/pil 3 lensa kiri atas, sidik jari DI LAYAR (in-display). Reno 12 F: modul LINGKARAN BESAR tengah atas (Halo Light) + sidik jari DI LAYAR. Reno 13 5G: pulau KOTAK 3 lensa segitiga + sidik jari DI LAYAR.",
  ].join("\n"),

  vivo: [
    "PANDUAN FISIK KHUSUS VIVO (INDONESIA):",
    "- Bodi MELENGKUNG + SIDIK JARI BELAKANG:",
    "  * Y91: 2 lensa vertikal modul pil sempit kiri atas + flash di bawah + sidik jari belakang tengah.",
    "  * Y12 / Y15 / Y17 / Y19: 3 lensa vertikal modul pil sempit kiri atas + flash di bawah + sidik jari belakang tengah.",
    "  * Y30: pulau persegi panjang 4 lensa bentuk L kiri atas + sidik jari belakang tengah.",
    "- Bodi MELENGKUNG + TANPA SIDIK JARI BELAKANG:",
    "  * Y91c: 1 lensa tunggal pil sempit kiri atas + flash di bawah, tanpa sidik jari belakang.",
    "  * Y12s / Y15s: pulau kamera HITAM KOMPAK kecil (hampir kotak/persegi panjang pendek) kiri atas berisi 2 lensa berukuran sedang sejajar vertikal + flash mini di dalam sudut pulau, TANPA strip perak bawah dan TANPA 2 ring kamera raksasa menonjol (Y15s sering bertekstur garis horizontal halus/ribbed), sidik jari samping.",
    "  * Y20 / Y20s: pulau persegi panjang vertikal ramping dengan 3 lensa vertikal + flash di bawah dalam pulau, sidik jari samping.",
    "  * Y21 / Y21s / Y33s: ciri khas sangat jelas yaitu pulau persegi panjang gelap vertikal (1 lensa utama besar di atas + 2 lensa kecil di tengah) dengan STRIP PERAK HORIZONTAL di bagian bawah pulau (tempat flash + tulisan '1:1.8-2.4 ASPH'), dan tulisan '50MP 24-26 mm' di kanan atas modul pada Y21s/Y33s, bodi melengkung kilap, sidik jari samping.",
    "- Bodi KOTAK PINGGIR RATA (flat edge) + TANPA SIDIK JARI BELAKANG:",
    "  * Y16 / Y17s / Y18 / Y27: bodi datar, 2 RING KAMERA RAKSASA bulat menonjol besar vertikal di atas panel persegi panjang kilap kiri atas dengan flash di sampingnya (SANGAT berbeda dari pulau hitam kecil rata milik Y15s/Y12s!), sidik jari samping.",
    "  * Y19s / Y28 / Y29: bodi datar, modul persegi panjang/kotak vertikal kiri atas berisi 2 lensa vertikal + cincin lampu notifikasi Dynamic Light, sidik jari samping.",
    "  * Y22 / Y27s / Y35 / Y36: bodi datar kotak, pulau kotak besar berisi 2 RING KAMERA SANGAT BESAR vertikal sama ukuran + flash di kanan dalam pulau (TIDAK punya strip flash perak bawah seperti Y21s!), sidik jari samping.",
    "  * Y100 (Indonesia 4G/5G): bodi datar, modul persegi panjang vertikal kiri atas berisi 3 lensa vertikal + flash, sidik jari DI LAYAR (in-display).",
    "  * V27 / V29 / V30 / V30e / V40 / V40 Lite / V50 / iQOO Z9 5G: sidik jari DI LAYAR (in-display), tanpa jack 3.5mm (V30 punya modul persegi panjang tinggi dengan lampu kotak Aura Light besar di paruh bawah; V30e modul LINGKARAN besar di KIRI ATAS; V40/V40 Lite/V50 modul pil oval vertikal + ring Aura Light bulat; S1 Pro modul kotak belah ketupat tengah atas).",
    "  * Y03 / Y03t: bodi datar, 2 lensa vertikal langsung tanpa pulau lebar (pil ramping) + flash di kanan, tanpa sidik jari.",
  ].join("\n"),

  xiaomi: [
    "PANDUAN FISIK KHUSUS XIAOMI / REDMI (INDONESIA):",
    "- Sidik jari di DALAM modul kamera kotak hitam lebar: Redmi 10A (1 lensa), Redmi 10C / 12C (2 lensa + logo Redmi besar dalam panel kotak).",
    "- Modul TENGAH ATAS dengan sidik jari di bawah lensa: Redmi 9 (pil vertikal di TENGAH ATAS berisi 3 lensa vertikal + SENSOR SIDIK JARI BULAT di bagian bawah pil + lensa ke-4 & flash di kanan pil, dikelilingi lingkaran tekstur halus!), Redmi Note 8 Pro (pil vertikal 4 lensa + sidik jari di bawah modul tengah atas), Redmi Note 9 (pulau kotak 4 lensa tengah atas + sidik jari tepat di bawah), Redmi Note 9S/9 Pro (pulau kotak 4 lensa tengah atas + sidik jari SAMPING, tanpa sidik jari belakang).",
    "- Modul LINGKARAN BESAR di tengah atas (tanpa sidik jari belakang): Redmi A3, Redmi A3x, Redmi 14C (bodi datar, sidik jari samping), Redmi Note 14 Pro 5G & 14 Pro+ 5G (pulau tengah membulat + sidik jari DI LAYAR).",
    "- Lensa terpisah TANPA pulau modul (frameless, bodi datar, tanpa sidik jari belakang): Redmi 12 (3 lensa segitiga, sidik jari samping), Redmi 13 (2 lensa besar + flash, sidik jari samping), Redmi Note 13 4G / 13 Pro 4G / 13 Pro+ 5G (3 lensa terpisah + sidik jari DI LAYAR).",
    "- Bodi melengkung + sidik jari tengah belakang: Redmi 4X / 5 Plus (1 lensa), Redmi 6 (2 lensa horizontal), Redmi 7 / S2 / Note 5 / Note 6 Pro / Note 7 (2 lensa vertikal pil kiri atas), Redmi 8 (2 lensa tengah atas), Redmi 9C (pulau kotak 3 lensa kiri atas), Redmi Note 8 (4 lensa pil kiri atas). Redmi A1 / A2: pulau kotak 2 lensa kiri atas TANPA sidik jari belakang. Redmi A5 (2025): pil oval vertikal 2 lensa kiri atas + sidik jari samping.",
    "- Pulau persegi panjang 4 lensa vertikal kiri atas dengan BINGKAI PERAK/SILVER KHAS pada lensa paling atas (bodi melengkung, tanpa sidik jari belakang): Redmi 9T, Redmi 10, Redmi Note 10 / 10S / 10 Pro (sering bertuliskan 'ULTRA' / 'PREMIUM' di samping lensa) / Note 11 / 11S / 11 Pro.",
    "- Bodi datar + pulau kotak/persegi panjang TANPA bingkai perak di lensa atas: Redmi 13C (2 ring kamera bulat besar vertikal di kiri + flash di kanan dalam pulau kotak kilap, sidik jari samping), Redmi Note 12 / 12S / 12 Pro (sidik jari samping), Redmi Note 13 5G (sidik jari samping), Redmi Note 13 Pro 5G (pulau kotak 2 lensa besar + 1 kecil terbagi garis grid, sidik jari DI LAYAR), Redmi Note 14 / 14 5G (pulau kotak membulat kiri atas isi 3 lensa + flash susunan grid 2x2, sidik jari DI LAYAR), Xiaomi 13T / 14T (pulau kotak LEICA kiri atas + sidik jari DI LAYAR).",
  ].join("\n"),

  poco: [
    "PANDUAN FISIK KHUSUS POCO (INDONESIA):",
    "- Panel kamera hitam LEBAR penuh melintang atas (wide visor) bertuliskan POCO: M3, M4 5G, M4 Pro 4G, M5, X5 5G, X5 Pro 5G, X6 5G & X6 Pro 5G (grid 2x2 di visor lebar), C65 (tanpa sidik jari belakang), dan C40 (ADA sidik jari bulat di dalam panel hitam!).",
    "- Modul LINGKARAN / squircle besar di tengah atas: X3 NFC, X3 Pro (4 lensa kotak dalam lingkaran), C75 (lingkaran besar tengah atas 4 lubang 2x2, sidik jari samping), X7 5G (pulau kotak-membulat/squircle tengah atas grid 2x2, sidik jari DI LAYAR).",
    "- 2-3 lensa tanpa visor lebar: POCO M6 (2 lensa terpisah + ring flash, sidik jari samping), POCO M6 Pro 4G (punggung dua warna kilap/matte + 3 lensa terpisah menonjol di kiri atas, BUKAN visor blok hitam lebar, sidik jari DI LAYAR), POCO F5 (3 lensa segitiga frameless, sidik jari samping), POCO F6 (2 ring besar + flash, sidik jari DI LAYAR), POCO X7 Pro 5G (modul pil vertikal 2 lensa + sidik jari DI LAYAR), POCO C71 (pil oval 2 lensa kiri atas, sidik jari samping).",
    "- Modul persegi panjang vertikal kiri atas: M3 Pro 5G (3 lensa), M5s (4 lensa).",
  ].join("\n"),

  samsung: [
    "PANDUAN FISIK KHUSUS SAMSUNG GALAXY (INDONESIA):",
    "- Lensa menonjol langsung TANPA pulau modul (frameless rings) + flash di kanan + tanpa sidik jari belakang:",
    "  * 2 lensa vertikal frameless: Galaxy A04, A04e, A05 (tanpa FP), A06 (sidik jari samping).",
    "  * 3 lensa vertikal frameless: Galaxy A04s, A05s, A14, A15, A16, A24, A25 5G, M14 5G, M15 5G (sidik jari samping); Galaxy A34 5G, A35 5G, A54 5G, A55 5G, S23 FE, S24 (sidik jari DI LAYAR / in-display, tanpa jack 3.5mm).",
    "  * 4 lensa frameless (3 lensa besar vertikal di kiri + kolom kanan berisi lensa kecil ke-4 dan flash): CEK URUTAN KOLOM KANAN! Galaxy A13 = LENSA KECIL KE-4 DI KANAN ATAS dan LED FLASH DI BAWAHNYA (sidik jari samping). Galaxy A32 4G = LED FLASH DI KANAN ATAS dan LENSA KECIL KE-4 DI BAWAHNYA (sidik jari di layar). Galaxy S23/S24/S25 Ultra = bodi kotak siku tajam + 3 besar kiri + 2 kanan.",
    "- Pulau PIL OVAL VERTIKAL menyatu (3 lensa dalam satu pulau pil kiri atas): Galaxy A26 5G (sidik jari samping), Galaxy A36 5G & A56 5G (sidik jari DI LAYAR, tanpa jack), Galaxy S21 FE & Galaxy S22 (pulau menyatu kiri atas, sidik jari DI LAYAR).",
    "- Pulau KOTAK 2x2 kiri atas (tanpa sidik jari belakang): Galaxy A12, A22, M12, M22 (4 lensa kotak + flash di bawah pulau), A03 (2 lensa dalam kotak).",
    "- Pulau persegi panjang 4 lensa bentuk L kiri atas: Galaxy A23 (sidik jari samping); Galaxy A33 5G, A51, A52, A53 5G, A73 5G (sidik jari DI LAYAR); Galaxy A21s (ADA sidik jari belakang tengah).",
    "- Sidik jari belakang tengah + modul pil/persegi panjang: Galaxy A10s (2 lensa pil), A11 (3 lensa pil), A20 (2 lensa pil), A20s (3 lensa pil), M21 (3 lensa persegi panjang).",
  ].join("\n"),

  realme: [
    "PANDUAN FISIK KHUSUS REALME (INDONESIA):",
    "- 2 lensa HORIZONTAL modul pil kiri atas: Realme 2 (ADA sidik jari belakang), Realme C1 / C2 (TANPA sidik jari belakang).",
    "- Pulau KOTAK 2x2 kiri atas + SIDIK JARI BELAKANG: C12, C15, C21, C21Y, C25Y; Narzo 50A (sidik jari di dalam panel kotak lebar).",
    "- Pulau KOTAK 2x2 kiri atas + TANPA SIDIK JARI BELAKANG: C11 (2 lensa), C11 2021 / C20 (1 lensa).",
    "- Bodi kotak rata + 3 ring bulat besar segitiga mirip iPhone (tanpa sidik jari belakang): C51, C53, C63, Note 50.",
    "- Bodi kotak rata + 2 lensa vertikal terpisah langsung tanpa pulau besar (tanpa sidik jari belakang): C33, C61, Note 60, Note 60x (BUKAN 3 ring boba segitiga!).",
    "- Bodi kotak rata + 2 ring besar vertikal / pulau persegi panjang vertikal kiri atas (tanpa sidik jari belakang): C55, C67 (2 ring besar vertikal); C65, C75, C75x (pulau persegi panjang vertikal kiri atas, sidik jari samping).",
    "- Modul LINGKARAN besar: Realme 11 (4G, lingkaran besar di KIRI ATAS), Realme 12 5G (lingkaran besar di TENGAH ATAS).",
    "- Modul persegi panjang 3 lensa segitiga (bodi datar, tanpa sidik jari belakang): C31, C35.",
  ].join("\n"),

  infinix: [
    "PANDUAN FISIK KHUSUS INFINIX (INDONESIA):",
    "- PELAT KAMERA METALIK LEBAR (~72% lebar punggung atas) berisi grid 2x2 (2 lensa bulat besar vertikal kiri + 1 lensa bulat kanan atas + CINCIN BULAT ACTIVE HALO berpola 4-LED bintang di kanan bawah + strip teks vertikal ujung kanan, tanpa sidik jari belakang): Note 40 (tepi datar) dan Note 40 Pro (tepi MELENGKUNG, sering punggung kulit vegan hijau Vintage Green / emas Titan Gold). BEDA JELAS dari Note 30 (flash kotak kecil tanpa cincin Active Halo bulat) dan BEDA JELAS dari Hot 40i/Smart 8 (kotak sempit 3 ring boba segitiga)!",
    "- Pelat kamera persegi panjang kilap lebar (~70% lebar atas) berisi grid 2x2 (3 lensa + lampu flash LED kotak/quad kecil di kanan bawah, TANPA cincin bulat Active Halo bergaris bintang): Note 30, Note 30 Pro.",
    "- Bodi datar + pulau KOTAK MEMBULAT sempit (~38% lebar) berbingkai tipis dengan 3 ring bulat besar segitiga ala iPhone (2 lensa hitam besar vertikal di kiri + 1 ring flash bulat besar di kanan, tanpa sidik jari belakang): Hot 40i, Hot 40, Hot 40 Pro (ada titik kecil/LED tambahan di atas ring flash), Smart 8 (sidik jari samping); GT 20 Pro (desain Cyber Mecha C-LED belakang + sidik jari DI LAYAR). JANGAN PERNAH pilih Note 50 / Note 50 Pro untuk modul kotak membulat 3 ring bulat boba ini!",
    "- Bodi datar + pulau KOTAK MEMBULAT berisi 2 lensa vertikal di kiri + flash kecil di kanan (BUKAN 3 ring boba segitiga): Smart 9 (sidik jari samping).",
    "- Note 50 / Note 50 Pro (2025): pulau kamera SEGI DELAPAN (chamfered octagonal 8 sisi miring!) metalik khas dengan 2 lensa kotak-membulat di kiri + sensor pil horizontal di kiri bawah + 1 lensa kecil kanan atas + LED flash horizontal kanan tengah, sidik jari DI LAYAR. Hanya pilih Note 50/50 Pro jika pulau kameranya benar-benar SEGI DELAPAN (8 sisi bersudut miring)!",
    "- Zero 30: tepi melengkung + pulau persegi panjang berbingkai emas kiri atas berisi 3 lensa + ring flash bulat (sidik jari DI LAYAR).",
    "- Bodi datar + 2-3 lensa vertikal kiri atas: Hot 30 (2 ring besar vertikal tanpa pulau + flash kanan), Hot 30i (persegi panjang 2 lensa), Hot 50, Hot 50i (persegi panjang vertikal ramping, sidik jari samping); Hot 50 Pro / Hot 50 Pro+ (3 lensa squircle vertikal ramping, Hot 50 Pro+ tepi melengkung, sidik jari DI LAYAR).",
    "- Sidik jari belakang tengah (bodi melengkung): Smart 5, Smart 6, Hot 9 Play, Hot 10 Play, Hot 11 Play, Hot 12 Play, Hot 20i.",
    "- Sidik jari di DALAM modul kamera kotak lebar: Smart 7.",
  ].join("\n"),

  tecno: [
    "PANDUAN FISIK KHUSUS TECNO (INDONESIA):",
    "- Sidik jari di dalam modul kotak lebar: Spark Go 2023.",
    "- Bodi datar + 3 ring bulat besar segitiga ala boba (2 lensa kiri + 1 ring flash besar kanan) dalam pulau kotak: Spark 10 Pro (ciri pembeda: ada titik sensor kecil tambahan di pojok kanan atas DI ATAS ring flash + tulisan '50MP AI CAMERA' di kanan bawah modul + teks vertikal 'TECNO SPARK'), Spark 10, Spark 10C, Spark 20, Spark 20C, Spark Go 2024 (sidik jari samping). Spark Go 1: pulau persegi panjang/pil vertikal 2 lensa kiri atas + sidik jari samping.",
    "- Pelat mecha lebar atas dengan lampu MiniLED + 3 lensa segitiga kiri: Pova 6, Pova 6 Pro 5G (sidik jari DI LAYAR).",
    "- Modul LINGKARAN BESAR di TENGAH ATAS: Spark 20 Pro+, Spark 30, Spark 30C (4 lubang 2x2 dalam lingkaran besar tengah, sidik jari samping).",
    "- Modul LINGKARAN BESAR di KIRI ATAS (off-center, BUKAN tengah): Spark 30 Pro (watch-dial kiri atas), Camon 30 & Camon 30 Pro 5G (lingkaran rangefinder kiri atas + titik lampu indikator merah kecil, sidik jari DI LAYAR).",
    "- Pulau persegi panjang futuristik kiri atas: Pova 5 (2 lensa, sidik jari samping), Camon 20 (3 lensa segitiga, sidik jari DI LAYAR).",
  ].join("\n"),

  itel: [
    "PANDUAN FISIK KHUSUS ITEL (INDONESIA):",
    "- Sidik jari belakang di dalam pulau kotak lebar: A60s, P40. Sidik jari belakang tengah + 1 lensa: A05s.",
    "- Bodi datar + 3 ring bulat besar segitiga kotak (sidik jari samping): A50, A70, P55 NFC. A80: pulau kotak 2 lensa vertikal + ring flash. P55 5G: 2 ring besar vertikal.",
    "- Modul LINGKARAN BESAR di KIRI ATAS: S23 (tepi datar), S23+ (layar & bodi melengkung, lingkaran kiri atas, sidik jari DI LAYAR).",
    "- Modul LINGKARAN BESAR di TENGAH ATAS (grid 2x2): RS4, S24 (sidik jari samping).",
    "- P65: modul mecha persegi panjang kiri atas. S25 / S25 Ultra: 3 lensa vertikal frameless (S25 Ultra tepi melengkung) + sidik jari DI LAYAR.",
  ].join("\n"),

  iphone: [
    "PANDUAN FISIK KHUSUS IPHONE:",
    "- Logo Apple di tengah punggung, TIDAK PERNAH punya sidik jari belakang.",
    "- 1 lensa bulat tunggal kiri atas: iPhone 6s (aluminium matte + jack 3.5mm), iPhone 7 (aluminium matte), iPhone 8 / SE 2020 / SE 2022 (kaca mengilap melengkung, logo tengah di SE), iPhone XR (kaca melengkung + flash bawah lensa), iPhone 16e (bodi kotak tepi datar + kaca matte + USB-C, 2025!).",
    "- 2 lensa HORIZONTAL pil: iPhone 7 Plus, 8 Plus (bodi melengkung).",
    "- 2 lensa VERTIKAL pil: iPhone X, XS, XS Max (bodi melengkung).",
    "- Pulau KOTAK + 2 lensa VERTIKAL (atas-bawah sejajar!): iPhone 11 (tepi melengkung, kaca kilap, Lightning), iPhone 12 / 12 mini (tepi datar, kaca kilap, Lightning).",
    "- Pulau KOTAK + 2 lensa DIAGONAL (miring kiri-atas ke kanan-bawah!): iPhone 13 / 13 mini / 14 / 14 Plus (tepi datar, kaca MENGILAP/glossy, Lightning), iPhone 15 / 15 Plus (tepi datar, kaca MATTE/DOFF buram, USB-C).",
    "- Modul PIL OVAL VERTIKAL 2 lensa + flash di luar kanan: iPhone 16 / 16 Plus (tepi datar, kaca matte, USB-C).",
    "- Pulau KOTAK + 3 lensa SEGITIGA: iPhone 11 Pro / Pro Max (melengkung, Lightning), 12 Pro / Pro Max, 13 Pro / Pro Max, 14 Pro / Pro Max (tepi datar, Lightning), 15 Pro / Pro Max, 16 Pro / Pro Max (tepi datar, USB-C).",
  ].join("\n"),
};

const COLOR_ROTATION_RULE = [
  "ATURAN BUKTI, ORIENTASI & DETAIL MIKRO:",
  "1) Geometri kamera, kode model, sidik jari, dan port SELALU lebih kuat dari warna bodi (jangan pernah menyingkirkan model yang kameranya cocok hanya karena warna/pencahayaan berbeda). Jika foto miring 90/180 derajat, baca arah lensa relatif terhadap posisi tegak HP.",
  "2) Namun untuk MEMBEDAKAN TIPE KEMBAR/MIRIP yang bentuk kameranya nyaris sama, WAJIB periksa detail mikro berikut: tulisan angka MP/teks dekat kamera (13MP/32MP/48MP/50MP/64MP/108MP/200MP/OIS/ZEISS/LEICA/ULTRA PREMIUM), tekstur & pola punggung (kulit vegan, garis vertikal halus, garis horizontal, pola potongan berlian/poligon, dua tekstur atas-kilap bawah-matte, kaca matte buram vs kaca mengilap), aksen fisik kecil (tonjolan tombol Key Island di bingkai kanan Samsung A06/A15/A16/A25/A35/A55, bingkai emas kamera OPPO A7/F9, ring perak lensa atas Redmi Note 10/11 & OPPO A55, strip flash perak bawah Vivo Y21/Y21s/Y33s, titik sensor LiDAR iPhone 12-16 Pro vs 11 Pro, titik merah rangefinder Tecno Camon 30, titik sensor kecil di atas ring flash Hot 40/Spark 10 Pro, cincin Active Halo/Aura Light/Dynamic Light, posisi & arah logo merek), serta warna resmi khas pabrik (mis. Vintage Green kulit vegan -> Infinix Note 40 Pro, Glowing Gold -> OPPO A38 bukan A18, Sunset Orange kulit -> OPPO A77s, Yellow + Key Island -> Galaxy A15/A25, Leather Blue kulit -> Realme C63, Deep Purple -> iPhone 14 Pro, Desert Titanium -> iPhone 16 Pro).",
].join("\n");

export function getBrandFieldGuide(brandHint: string | null): string {
  if (!brandHint) {
    return [
      COLOR_ROTATION_RULE,
      "PANDUAN RINGKAS DESAIN HP POPULER INDONESIA:",
      "- Bodi melengkung + sidik jari bulat di tengah punggung: umumnya keluaran 2018-2021 (OPPO A5s/A12/A15/A31/A53/F9/F11, Vivo Y12/Y15/Y17/Y91, Samsung A10s/A20/A21s, Redmi Note 7/8/9, Realme C12/C15/C21Y, Infinix Smart 5/6/Hot 10-12).",
      "- Modul TENGAH ATAS (center): Redmi 9 (pil vertikal tengah atas + sidik jari bulat di bawah pil dalam lingkaran tekstur), POCO X3 NFC/Pro (lingkaran besar tengah atas 4 lensa + logo POCO besar), Redmi A3/14C (lingkaran besar tengah atas tanpa sidik jari belakang), OPPO F11/A5 2020 (pil vertikal tengah atas + sidik jari belakang).",
      "- Bodi kotak pinggir rata (flat edge) + punggung polos tanpa sidik jari belakang: umumnya keluaran 2022-2025 (OPPO A17/A18/A38/A57/A58/A78/A60/A3x, Vivo Y16/Y17s/Y18/Y27/Y28, Samsung A04-A55 frameless, Redmi 12/13/13C/14C/Note 12/13, Realme C51/C53/C55/C35/Note 50, Infinix Smart 8/9/Hot 40/Note 40/Note 50 pulau segi delapan, Tecno Spark 10/20, iPhone 12-16).",
      "- Sidik jari di dalam panel modul kamera kotak lebar: Redmi 10A/10C/12C, Realme Narzo 50A, Infinix Smart 7, Tecno Spark Go 2023, itel A60s/P40, POCO C40.",
    ].join("\n");
  }
  const lower = brandHint.toLowerCase();
  let guide = BRAND_GUIDES.oppo;
  if (lower.includes("oppo")) guide = BRAND_GUIDES.oppo;
  else if (lower.includes("vivo")) guide = BRAND_GUIDES.vivo;
  else if (lower.includes("poco")) guide = BRAND_GUIDES.poco;
  else if (lower.includes("xiaomi") || lower.includes("redmi")) guide = BRAND_GUIDES.xiaomi;
  else if (lower.includes("samsung")) guide = BRAND_GUIDES.samsung;
  else if (lower.includes("realme")) guide = BRAND_GUIDES.realme;
  else if (lower.includes("infinix")) guide = BRAND_GUIDES.infinix;
  else if (lower.includes("tecno")) guide = BRAND_GUIDES.tecno;
  else if (lower.includes("itel")) guide = BRAND_GUIDES.itel;
  else if (lower.includes("iphone") || lower.includes("apple")) guide = BRAND_GUIDES.iphone;
  return `${COLOR_ROTATION_RULE}\n${guide}`;
}
