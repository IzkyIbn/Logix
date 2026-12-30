/**
 * Skill 1: Indonesian Smartphone Hardware Visual Field Guide.
 * Provides concrete, real-world visual hardware signatures per brand so Vision AI models
 * accurately distinguish body shape (curved vs flat), camera bump style, lens layout,
 * decorative glossy strips, and rear vs side fingerprint sensors.
 */

const BRAND_GUIDES: Record<string, string> = {
  oppo: [
    "PANDUAN FISIK KHUSUS OPPO (INDONESIA):",
    "- Bodi MELENGKUNG + SIDIK JARI BELAKANG:",
    "  * A5s / A12 / A11k / A7 / F9: 2 lensa HORIZONTAL dalam modul pil kecil di kiri atas + sidik jari bulat/oval di tengah punggung (A12 punya pola potongan berlian/poligon kilap di punggung).",
    "  * F11 / F11 Pro: 2 lensa VERTIKAL dalam modul pil di TENGAH ATAS + flash di atas modul + sidik jari bulat tepat di bawah kamera.",
    "  * A5 2020 / A9 2020: 4 lensa VERTIKAL sempit di TENGAH ATAS + flash di samping kanan + sidik jari belakang di bawah kamera.",
    "  * A31: 3 lensa VERTIKAL dalam modul pil ramping kiri atas + flash di bawah modul + sidik jari belakang tengah.",
    "  * A15 / A15s: pulau kamera KOTAK 2x2 (3 lensa + flash) di kiri atas + sidik jari belakang tengah.",
    "  * A53 / A33: pulau persegi panjang 3 lensa vertikal di kiri atas + sidik jari belakang tengah.",
    "- Bodi MELENGKUNG + TANPA SIDIK JARI BELAKANG:",
    "  * A3s: 2 lensa HORIZONTAL modul pil kecil kiri atas, punggung polos TANPA sidik jari belakang.",
    "  * A16 / A54 / A55 / A74 / A92: pulau persegi panjang lebar kiri atas (3-4 lensa), punggung polos tanpa sidik jari belakang.",
    "  * Reno 4 / 5 / 6: modul persegi panjang rapi 4 lensa vertikal kiri atas, punggung matte/glow tanpa sidik jari belakang.",
    "- Bodi KOTAK PINGGIR RATA (flat edge, 2022-2025) + TANPA SIDIK JARI BELAKANG:",
    "  * A57 / A77s / A60 / A3 / A3x: bodi kotak rata, 2 ring lensa besar vertikal di atas pulau persegi panjang kilap di kiri atas, tanpa sidik jari belakang.",
    "  * A17: bodi kotak rata, punggung bertekstur kulit/matte, 2 ring kamera besar vertikal menonjol (pil ramping), tanpa sidik jari belakang.",
    "  * A18 / A38 / A58 / A78: bodi kotak rata, 2 ring kamera besar vertikal di atas jalur kilap memanjang berbentuk pil di kiri atas, tanpa sidik jari belakang.",
    "  * Reno 7 / 8 / 11 F: bodi kotak rata, pulau persegi panjang lebar 3 lensa (2 ring besar + 1 kecil), tanpa sidik jari belakang.",
  ].join("\n"),

  vivo: [
    "PANDUAN FISIK KHUSUS VIVO (INDONESIA):",
    "- Bodi MELENGKUNG + SIDIK JARI BELAKANG:",
    "  * Y91: 2 lensa vertikal modul pil sempit kiri atas + flash di bawah + sidik jari belakang tengah.",
    "  * Y12 / Y15 / Y17 / Y19: 3 lensa vertikal modul pil sempit kiri atas + flash di bawah + sidik jari belakang tengah.",
    "  * Y30: pulau persegi panjang 4 lensa bentuk L kiri atas + sidik jari belakang tengah.",
    "- Bodi MELENGKUNG + TANPA SIDIK JARI BELAKANG:",
    "  * Y91c: 1 lensa tunggal pil sempit kiri atas + flash di bawah, tanpa sidik jari belakang.",
    "  * Y12s / Y15s / Y20 / Y20s / Y21 / Y21s / Y33s: pulau persegi panjang vertikal kiri atas (2-3 lensa), tanpa sidik jari belakang (sidik jari di tombol samping).",
    "- Bodi KOTAK PINGGIR RATA (flat edge) + TANPA SIDIK JARI BELAKANG:",
    "  * Y16 / Y17s / Y18 / Y19s / Y27 / Y28: bodi datar, 2 ring kamera besar vertikal di atas panel persegi panjang kilap kiri atas, tanpa sidik jari belakang.",
    "  * Y22 / Y27s / Y35 / Y36: bodi datar, pulau kotak besar berisi 2 ring kamera besar vertikal + flash di samping dalam pulau, tanpa sidik jari belakang.",
    "  * Y03: bodi datar, 2 lensa vertikal langsung tanpa pulau lebar (pil ramping) + flash di kanan.",
  ].join("\n"),

  xiaomi: [
    "PANDUAN FISIK KHUSUS XIAOMI / REDMI (INDONESIA):",
    "- Sidik jari di DALAM modul kamera kotak hitam lebar: Redmi 10A (1 lensa), Redmi 10C / 12C (2 lensa + logo Redmi besar dalam panel kotak).",
    "- Modul LINGKARAN BESAR di tengah atas (tanpa sidik jari belakang): Redmi A3, Redmi 14C (bodi datar).",
    "- Lensa terpisah TANPA pulau modul (frameless, bodi datar kaca, tanpa sidik jari belakang): Redmi 12 (3 lensa segitiga), Redmi 13 (2 lensa besar + flash).",
    "- Bodi melengkung + sidik jari tengah belakang: Redmi 8 (2 lensa tengah atas), Redmi 9 (tengah atas dalam lingkaran tipis), Redmi 9C (pulau kotak 3 lensa kiri atas), Redmi A2 (pulau kotak 2 lensa kiri atas), Redmi Note 7 (2 lensa pil kiri atas), Redmi Note 8 (4 lensa pil kiri atas), Redmi Note 9 (pulau kotak 4 lensa di TENGAH ATAS).",
    "- Pulau persegi panjang 4 lensa vertikal kiri atas (ring atas sering beraksen perak, tanpa sidik jari belakang): Redmi 9T, Redmi 10, Redmi Note 10 / 10S / 10 Pro / 11 / 11 Pro.",
    "- Bodi datar + 3 lensa segitiga (tanpa sidik jari belakang): Redmi 13C, Redmi Note 12 / 12 Pro (pulau persegi panjang), Redmi Note 13 / 13 Pro (pulau kotak).",
  ].join("\n"),

  poco: [
    "PANDUAN FISIK KHUSUS POCO (INDONESIA):",
    "- Panel kamera hitam LEBAR penuh melintang atas (wide visor) bertuliskan POCO: M3, M4 Pro 4G, M5, M6 Pro, X5 5G, X6 Pro 5G, C65 (tanpa sidik jari belakang), dan C40 (ADA sidik jari bulat di dalam panel hitam!).",
    "- Modul LINGKARAN besar di tengah atas + tulisan POCO besar: X3 NFC, X3 Pro (4 lensa kotak dalam lingkaran, tanpa sidik jari belakang).",
    "- Modul persegi panjang vertikal kiri atas: M3 Pro 5G (3 lensa), M5s (4 lensa).",
  ].join("\n"),

  samsung: [
    "PANDUAN FISIK KHUSUS SAMSUNG GALAXY (INDONESIA):",
    "- Lensa menonjol langsung TANPA pulau modul (frameless rings) + flash di kanan + tanpa sidik jari belakang:",
    "  * 2 lensa vertikal: Galaxy A04, A04e, A05, A06.",
    "  * 3 lensa vertikal: Galaxy A04s, A05s, A14, A15, A16, A24, A25 5G, A34 5G, A35 5G, A54 5G, A55 5G.",
    "- Pulau KOTAK 2x2 kiri atas (tanpa sidik jari belakang): Galaxy A12, A22, M12, M22 (4 lensa kotak + flash di bawah pulau), A03 (2 lensa dalam kotak).",
    "- Pulau persegi panjang 4 lensa bentuk L kiri atas: Galaxy A13, A23, A32, A33 5G, A51, A52 (tanpa sidik jari belakang); A21s (ADA sidik jari belakang tengah).",
    "- Sidik jari belakang tengah + modul pil/persegi panjang: Galaxy A10s (2 lensa pil), A11 (3 lensa pil), A20 (2 lensa pil), A20s (3 lensa pil), M21 (3 lensa persegi panjang).",
  ].join("\n"),

  realme: [
    "PANDUAN FISIK KHUSUS REALME (INDONESIA):",
    "- 2 lensa HORIZONTAL modul pil kiri atas: Realme 2 (ADA sidik jari belakang), Realme C1 / C2 (TANPA sidik jari belakang).",
    "- Pulau KOTAK 2x2 kiri atas + SIDIK JARI BELAKANG: C12, C15, C21, C21Y, C25Y; Narzo 50A (sidik jari di dalam panel kotak lebar).",
    "- Pulau KOTAK 2x2 kiri atas + TANPA SIDIK JARI BELAKANG: C11 (2 lensa), C11 2021 / C20 (1 lensa).",
    "- Bodi kotak rata + 3 ring bulat besar segitiga mirip iPhone (tanpa sidik jari belakang): C51, C53, C61, C63, Note 50.",
    "- Bodi kotak rata + 2 ring besar vertikal (tanpa sidik jari belakang): C55, C67; C33 (2 lensa terpisah frameless tanpa pulau).",
    "- Modul persegi panjang 3 lensa segitiga (bodi datar, tanpa sidik jari belakang): C31, C35.",
  ].join("\n"),

  infinix: [
    "PANDUAN FISIK KHUSUS INFINIX (INDONESIA):",
    "- Bodi datar + 3 ring bulat besar ala boba di pulau kotak besar (tanpa sidik jari belakang): Smart 8, Smart 9, Hot 40i, Hot 40 Pro, Note 30, Note 40.",
    "- Bodi datar + 2 lensa vertikal (tanpa sidik jari belakang): Hot 30 (pil), Hot 30i (persegi panjang), Hot 50 (3 lensa vertikal ramping).",
    "- Sidik jari belakang tengah (bodi melengkung): Smart 5, Smart 6, Hot 9 Play, Hot 10 Play, Hot 11 Play, Hot 12 Play, Hot 20i.",
    "- Sidik jari di DALAM modul kamera kotak lebar: Smart 7.",
  ].join("\n"),

  tecno: [
    "PANDUAN FISIK KHUSUS TECNO (INDONESIA):",
    "- Sidik jari di dalam modul kotak lebar: Spark Go 2023.",
    "- Bodi datar + 3 ring bulat besar segitiga dalam pulau kotak (tanpa sidik jari belakang): Spark Go 2024, Spark 10C, Spark 10 Pro, Spark 20, Spark 20C.",
    "- Pulau persegi panjang futuristik: Pova 5 (2 lensa), Camon 20 (3 lensa segitiga).",
  ].join("\n"),

  itel: [
    "PANDUAN FISIK KHUSUS ITEL (INDONESIA):",
    "- Sidik jari belakang di dalam pulau kotak lebar: A60s, P40. Sidik jari belakang tengah + 1 lensa: A05s.",
    "- Bodi datar + 3 ring bulat besar segitiga kotak (tanpa sidik jari belakang): A70, P55, P55 NFC.",
    "- Modul lingkaran besar: S23.",
  ].join("\n"),

  iphone: [
    "PANDUAN FISIK KHUSUS IPHONE:",
    "- Logo Apple di tengah punggung, TIDAK PERNAH punya sidik jari belakang.",
    "- 2 lensa HORIZONTAL pil: iPhone 7 Plus, 8 Plus (bodi melengkung).",
    "- 2 lensa VERTIKAL pil: iPhone X, XS Max (bodi melengkung). 1 lensa bulat: iPhone XR.",
    "- Pulau KOTAK + 2 lensa VERTIKAL: iPhone 11 (bodi melengkung), iPhone 12 (bodi kotak rata).",
    "- Pulau KOTAK + 2 lensa DIAGONAL (miring): iPhone 13, 14, 15 (bodi kotak rata).",
    "- Pulau KOTAK + 3 lensa SEGITIGA: iPhone 11 Pro (melengkung), 12 Pro Max / 13 Pro (kotak rata).",
  ].join("\n"),
};

export function getBrandFieldGuide(brandHint: string | null): string {
  if (!brandHint) {
    return [
      "PANDUAN RINGKAS DESAIN HP POPULER INDONESIA:",
      "- Bodi melengkung + sidik jari bulat di tengah punggung: umumnya keluaran 2018-2021 (OPPO A5s/A12/A15/A31/A53/F9/F11, Vivo Y12/Y15/Y17/Y91, Samsung A10s/A20/A21s, Redmi Note 7/8/9, Realme C12/C15/C21Y, Infinix Smart 5/6/Hot 10-12).",
      "- Bodi kotak pinggir rata (flat edge) + punggung polos tanpa sidik jari belakang: umumnya keluaran 2022-2025 (OPPO A17/A18/A38/A57/A58/A78/A60/A3x, Vivo Y16/Y17s/Y18/Y27/Y28, Samsung A04-A55 frameless, Redmi 12/13/13C/14C/Note 12/13, Realme C51/C53/C55/Note 50, Infinix Smart 8/9/Hot 40, Tecno Spark 10/20, iPhone 12-15).",
      "- Sidik jari di dalam panel modul kamera kotak lebar: Redmi 10A/10C/12C, Realme Narzo 50A, Infinix Smart 7, Tecno Spark Go 2023, itel A60s/P40, POCO C40.",
    ].join("\n");
  }
  const lower = brandHint.toLowerCase();
  if (lower.includes("oppo")) return BRAND_GUIDES.oppo;
  if (lower.includes("vivo")) return BRAND_GUIDES.vivo;
  if (lower.includes("poco")) return BRAND_GUIDES.poco;
  if (lower.includes("xiaomi") || lower.includes("redmi")) return BRAND_GUIDES.xiaomi;
  if (lower.includes("samsung")) return BRAND_GUIDES.samsung;
  if (lower.includes("realme")) return BRAND_GUIDES.realme;
  if (lower.includes("infinix")) return BRAND_GUIDES.infinix;
  if (lower.includes("tecno")) return BRAND_GUIDES.tecno;
  if (lower.includes("itel")) return BRAND_GUIDES.itel;
  if (lower.includes("iphone") || lower.includes("apple")) return BRAND_GUIDES.iphone;
  return BRAND_GUIDES.oppo;
}
