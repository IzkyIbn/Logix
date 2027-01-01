export type ModelMicroProfile = {
  mainCameraMp?: number;
  officialColors: string[];
  exclusiveColorKeywords?: string[];
  textureKeywords?: string[];
  accentKeywords?: string[];
  hasKeyIsland?: boolean;
  hasLidar?: boolean;
  shortCue: string;
};

function slug(value: string) {
  return value.toLowerCase().replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const MODEL_MICRO_PROFILES: Record<string, ModelMicroProfile> = {
  // ===== INFINIX =====
  "infinix-note-40-pro": {
    mainCameraMp: 108,
    officialColors: ["Vintage Green (kulit vegan)", "Titan Gold", "Racing Grey"],
    exclusiveColorKeywords: ["vintage green", "hijau tua", "hijau kulit", "kulit vegan hijau", "green leather", "racing"],
    textureKeywords: ["kulit vegan", "vegan leather", "leather", "kulit"],
    accentKeywords: ["active halo", "cincin halo", "4-led", "108mp"],
    shortCue: "warna resmi Vintage Green (kulit vegan hijau tua)/Titan Gold/Racing Grey · 108MP OIS · tepi melengkung + cincin Active Halo",
  },
  "infinix-note-40": {
    mainCameraMp: 108,
    officialColors: ["Titan Gold", "Obsidian Black"],
    exclusiveColorKeywords: ["obsidian black", "hitam matte"],
    accentKeywords: ["active halo", "cincin halo", "108mp"],
    shortCue: "warna resmi Titan Gold/Obsidian Black (tanpa kulit vegan hijau Vintage Green) · 108MP · tepi datar + cincin Active Halo",
  },
  "infinix-hot-40-pro": {
    mainCameraMp: 108,
    officialColors: ["Horizon Gold", "Palm Blue", "Starlit Black", "Starfall Green"],
    accentKeywords: ["108mp", "titik sensor"],
    shortCue: "warna resmi Horizon Gold/Palm Blue/Starlit Black/Starfall Green · teks kamera 108MP + titik sensor kecil di atas ring flash",
  },
  "infinix-hot-40": {
    mainCameraMp: 50,
    officialColors: ["Horizon Gold", "Palm Blue", "Starlit Black", "Starfall Green"],
    accentKeywords: ["50mp", "titik sensor"],
    shortCue: "warna resmi Horizon Gold/Palm Blue/Starlit Black/Starfall Green · teks kamera 50MP + punggung kilau kristal diagonal",
  },
  "infinix-hot-40i": {
    mainCameraMp: 50,
    officialColors: ["Horizon Gold", "Palm Blue", "Starlit Black", "Starfall Green"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Horizon Gold/Palm Blue/Starlit Black/Starfall Green · teks kamera 50MP + bodi lebih ringkas 6.56 inci",
  },
  "infinix-smart-8": {
    mainCameraMp: 13,
    officialColors: ["Timber Black", "Shiny Gold", "Crystal Green", "Galaxy White"],
    exclusiveColorKeywords: ["galaxy white", "putih"],
    accentKeywords: ["13mp"],
    shortCue: "warna resmi Timber Black/Shiny Gold/Crystal Green/Galaxy White · teks kamera 13MP (bukan 50MP/108MP)",
  },

  // ===== OPPO =====
  "oppo-a18": {
    mainCameraMp: 8,
    officialColors: ["Glowing Black", "Glowing Blue"],
    exclusiveColorKeywords: ["glowing blue", "biru"],
    shortCue: "warna resmi Glowing Black/Glowing Blue (tidak ada emas/hijau) · kamera 8MP tanpa tulisan 50MP",
  },
  "oppo-a38": {
    mainCameraMp: 50,
    officialColors: ["Glowing Black", "Glowing Gold"],
    exclusiveColorKeywords: ["glowing gold", "emas", "gold"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Glowing Black/Glowing Gold (emas berkilau, tidak ada biru) · kamera 50MP",
  },
  "oppo-a58": {
    mainCameraMp: 50,
    officialColors: ["Glowing Black", "Dazzling Green"],
    exclusiveColorKeywords: ["dazzling green", "hijau sutra", "hijau"],
    accentKeywords: ["innovative ai camera", "50mp"],
    shortCue: "warna resmi Glowing Black/Dazzling Green (tekstur sutra satin) · jalur oval panjang bertuliskan Innovative AI Camera",
  },
  "oppo-a78": {
    mainCameraMp: 50,
    officialColors: ["Aqua Green (pola berlian)", "Mist Black"],
    exclusiveColorKeywords: ["aqua green", "hijau laut", "hijau berlian"],
    textureKeywords: ["diamond matrix", "berlian", "grid berlian"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Aqua Green (pola Diamond Matrix berkilau)/Mist Black · sidik jari di layar",
  },
  "oppo-a57": {
    mainCameraMp: 13,
    officialColors: ["Glowing Black", "Glowing Green"],
    exclusiveColorKeywords: ["glowing green", "hijau"],
    shortCue: "warna resmi Glowing Black/Glowing Green (OPPO Glow matte) · kamera 13MP",
  },
  "oppo-a77s": {
    mainCameraMp: 50,
    officialColors: ["Sunset Orange (kulit vegan)", "Starry Black"],
    exclusiveColorKeywords: ["sunset orange", "oranye", "orange", "kulit oranye"],
    textureKeywords: ["kulit vegan", "fibreglass leather", "leather", "kulit jeruk"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Sunset Orange (kulit vegan oranye)/Starry Black · kamera 50MP",
  },
  "oppo-a16": {
    mainCameraMp: 13,
    officialColors: ["Crystal Black", "Space Silver", "Pearl Blue"],
    exclusiveColorKeywords: ["space silver", "silver", "perak"],
    shortCue: "warna resmi Crystal Black/Space Silver/Pearl Blue · 3 lensa 13MP",
  },
  "oppo-a54": {
    mainCameraMp: 13,
    officialColors: ["Crystal Black", "Starry Blue"],
    exclusiveColorKeywords: ["starry blue"],
    shortCue: "warna resmi Crystal Black/Starry Blue (gradasi biru mengilap) · pulau kamera sedikit lebih kotak dari A16",
  },
  "oppo-a55": {
    mainCameraMp: 50,
    officialColors: ["Rainbow Blue", "Starry Black"],
    exclusiveColorKeywords: ["rainbow blue", "pelangi"],
    accentKeywords: ["50mp", "ring perak", "ring pelangi"],
    shortCue: "warna resmi Rainbow Blue/Starry Black · ring perak/pelangi melingkari lensa atas + teks 50MP",
  },
  "oppo-a5s": {
    mainCameraMp: 13,
    officialColors: ["Black", "Red", "Blue", "Green"],
    shortCue: "warna resmi Black/Red polos mengilap mulus (tanpa pola poligon berlian A12 dan tanpa bingkai emas A7)",
  },
  "oppo-a12": {
    mainCameraMp: 13,
    officialColors: ["Black (pola berlian)", "Blue (pola berlian)"],
    textureKeywords: ["berlian", "diamond", "poligon", "geometris"],
    shortCue: "ciri khas pola potongan berlian 3D/poligon geometris di punggung (hitam/biru)",
  },
  "oppo-a7": {
    mainCameraMp: 13,
    officialColors: ["Glaring Gold", "Glaze Blue"],
    exclusiveColorKeywords: ["glaring gold", "emas", "gold"],
    textureKeywords: ["garis vertikal", "brushed", "serat halus"],
    accentKeywords: ["bingkai emas", "gold rim", "ring emas"],
    shortCue: "warna resmi Glaring Gold/Glaze Blue · tekstur garis vertikal halus + bingkai EMAS tipis mengelilingi pil kamera & sidik jari",
  },
  "oppo-f9": {
    mainCameraMp: 16,
    officialColors: ["Sunrise Red", "Twilight Blue", "Starry Purple"],
    exclusiveColorKeywords: ["sunrise red", "starry purple", "ungu", "kelopak"],
    textureKeywords: ["kelopak", "berlian gradasi", "petal"],
    accentKeywords: ["bingkai emas", "gold rim"],
    shortCue: "warna resmi Sunrise Red/Twilight Blue/Starry Purple gradasi kelopak berlian + bingkai tipis di pil kamera",
  },

  // ===== SAMSUNG =====
  "samsung-galaxy-a05": {
    mainCameraMp: 50,
    officialColors: ["Black", "Light Green", "Silver"],
    textureKeywords: ["garis vertikal", "stripe", "bergaris"],
    hasKeyIsland: false,
    shortCue: "warna resmi Black/Light Green/Silver · punggung bergaris vertikal halus · TANPA tonjolan Key Island di tombol samping",
  },
  "samsung-galaxy-a06": {
    mainCameraMp: 50,
    officialColors: ["Blue Black", "Gold", "Light Blue"],
    exclusiveColorKeywords: ["gold", "emas", "light blue", "biru muda"],
    textureKeywords: ["garis vertikal", "stripe", "bergaris"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Blue Black/Gold/Light Blue · punggung bergaris vertikal + ADA tonjolan Key Island di sisi tombol kanan",
  },
  "samsung-galaxy-a05s": {
    mainCameraMp: 50,
    officialColors: ["Black", "Light Green", "Silver", "Light Violet"],
    hasKeyIsland: false,
    shortCue: "warna resmi Black/Light Green/Silver/Light Violet · 3 lensa frameless · TANPA Key Island",
  },
  "samsung-galaxy-a14": {
    mainCameraMp: 50,
    officialColors: ["Black", "Dark Red", "Silver", "Light Green"],
    exclusiveColorKeywords: ["dark red", "merah tua", "maroon", "burgundy"],
    textureKeywords: ["garis vertikal", "beralur", "linear", "mikro"],
    hasKeyIsland: false,
    shortCue: "warna resmi Black/Dark Red/Silver · punggung plastik BERALUR garis mikro vertikal · TANPA Key Island",
  },
  "samsung-galaxy-a15": {
    mainCameraMp: 50,
    officialColors: ["Yellow", "Blue Black", "Light Blue"],
    exclusiveColorKeywords: ["yellow", "kuning"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Yellow (kuning cerah)/Blue Black/Light Blue · punggung polos kilap + ADA Key Island di tombol samping",
  },
  "samsung-galaxy-a16": {
    mainCameraMp: 50,
    officialColors: ["Light Green", "Gold", "Blue Black"],
    exclusiveColorKeywords: ["gold", "emas", "mint", "light green"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Light Green/Gold/Blue Black · punggung polos rata tipis + ADA Key Island di tombol samping",
  },
  "samsung-galaxy-a24": {
    mainCameraMp: 50,
    officialColors: ["Black", "Silver", "Light Green"],
    hasKeyIsland: false,
    shortCue: "warna resmi Black/Silver/Light Green · punggung mengilap polos · TANPA Key Island",
  },
  "samsung-galaxy-a25-5g": {
    mainCameraMp: 50,
    officialColors: ["Yellow", "Blue", "Blue Black"],
    exclusiveColorKeywords: ["yellow", "kuning", "fantasy blue"],
    textureKeywords: ["haze", "grid", "prisma"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Yellow/Blue/Blue Black · punggung berpola haze/kotak halus + ADA Key Island",
  },
  "samsung-galaxy-a34-5g": {
    mainCameraMp: 48,
    officialColors: ["Awesome Lime", "Awesome Violet", "Awesome Silver", "Awesome Graphite"],
    exclusiveColorKeywords: ["awesome lime", "hijau limau", "lime", "prismatik", "pelangi"],
    hasKeyIsland: false,
    shortCue: "warna resmi Awesome Lime/Violet/Silver prismatik/Graphite · plastik matte/glastik · TANPA Key Island",
  },
  "samsung-galaxy-a35-5g": {
    mainCameraMp: 50,
    officialColors: ["Awesome Navy", "Awesome Iceblue", "Awesome Lilac"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Awesome Navy/Iceblue/Lilac · punggung KACA + bingkai plastik matte + ADA Key Island",
  },
  "samsung-galaxy-a54-5g": {
    mainCameraMp: 50,
    officialColors: ["Awesome Lime", "Awesome Violet", "Awesome Graphite", "Awesome White"],
    exclusiveColorKeywords: ["awesome lime", "hijau limau", "lime", "awesome white"],
    hasKeyIsland: false,
    shortCue: "warna resmi Awesome Lime/Violet/Graphite/White · punggung KACA mengilap · TANPA Key Island",
  },
  "samsung-galaxy-a55-5g": {
    mainCameraMp: 50,
    officialColors: ["Awesome Iceblue", "Awesome Navy", "Awesome Lilac", "Awesome Lemon"],
    exclusiveColorKeywords: ["awesome lemon", "lemon", "kuning muda"],
    accentKeywords: ["key island", "bingkai metal", "aluminium", "garis antena"],
    hasKeyIsland: true,
    shortCue: "warna resmi Awesome Iceblue/Navy/Lilac/Lemon · punggung KACA + bingkai METAL ALUMINIUM disikat bergaris antena + ADA Key Island",
  },

  // ===== REALME =====
  "realme-c51": {
    mainCameraMp: 50,
    officialColors: ["Mint Green", "Carbon Black"],
    exclusiveColorKeywords: ["mint green", "hijau mint"],
    textureKeywords: ["dua tekstur", "two-tone", "atas kilap", "bawah matte"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Mint Green/Carbon Black · punggung DUA TEKSTUR (atas kilap kaca, bawah matte glitter) · 50MP",
  },
  "realme-c53": {
    mainCameraMp: 50,
    officialColors: ["Champion Gold", "Mighty Black"],
    exclusiveColorKeywords: ["champion gold", "emas", "gold"],
    textureKeywords: ["garis kilau", "golden silk", "pita emas"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Champion Gold (kilau pita emas vertikal penuh)/Mighty Black · tanpa batas dua tekstur horizontal · 50MP",
  },
  "realme-note-50": {
    mainCameraMp: 13,
    officialColors: ["Sky Blue", "Midnight Black"],
    exclusiveColorKeywords: ["sky blue", "biru langit"],
    textureKeywords: ["dua tekstur", "two-tone"],
    accentKeywords: ["13mp"],
    shortCue: "warna resmi Sky Blue/Midnight Black · dua tekstur atas-kilap bawah-matte · kamera 13MP (bukan 50MP)",
  },
  "realme-c63": {
    mainCameraMp: 50,
    officialColors: ["Leather Blue (kulit vegan)", "Jade Green"],
    exclusiveColorKeywords: ["leather blue", "kulit vegan biru", "kulit biru", "jade green"],
    textureKeywords: ["kulit vegan", "vegan leather", "jahitan", "leather"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Leather Blue (kulit vegan biru dengan aksen jahitan)/Jade Green · pulau kamera kotak menonjol tegas · 50MP",
  },
  "realme-c61": {
    mainCameraMp: 50,
    officialColors: ["Sparkle Gold", "Dark Green"],
    exclusiveColorKeywords: ["sparkle gold", "emas", "dark green", "hijau tua"],
    textureKeywords: ["sparkle", "berkilau", "partikel"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Sparkle Gold/Dark Green (tekstur partikel kilau) · 2 ring vertikal terpisah · 50MP",
  },
  "realme-note-60": {
    mainCameraMp: 32,
    officialColors: ["Voyage Blue", "Marble Black"],
    exclusiveColorKeywords: ["voyage blue", "biru", "marble black"],
    accentKeywords: ["32mp"],
    shortCue: "warna resmi Voyage Blue/Marble Black (matte tangguh) · 2 ring vertikal terpisah · 32MP",
  },

  // ===== XIAOMI / REDMI =====
  "xiaomi-redmi-redmi-note-10": {
    mainCameraMp: 48,
    officialColors: ["Shadow Black", "Frost White", "Aqua Green"],
    exclusiveColorKeywords: ["aqua green", "hijau"],
    accentKeywords: ["48mp", "ring perak"],
    shortCue: "warna resmi Shadow Black/Frost White/Aqua Green · bodi melengkung · teks kamera 48MP",
  },
  "xiaomi-redmi-redmi-note-10s": {
    mainCameraMp: 64,
    officialColors: ["Onyx Gray", "Pebble White", "Ocean Blue"],
    exclusiveColorKeywords: ["ocean blue", "biru laut"],
    accentKeywords: ["64mp", "ring perak"],
    shortCue: "warna resmi Onyx Gray/Pebble White/Ocean Blue · bodi melengkung · teks kamera 64MP",
  },
  "xiaomi-redmi-redmi-note-10-pro": {
    mainCameraMp: 108,
    officialColors: ["Onyx Gray", "Glacier Blue", "Gradient Bronze"],
    exclusiveColorKeywords: ["gradient bronze", "perunggu", "bronze", "oranye"],
    accentKeywords: ["108mp", "ultra premium", "ring perak"],
    shortCue: "warna resmi Onyx Gray/Glacier Blue/Gradient Bronze (perunggu) · teks kamera 108MP + ULTRA PREMIUM",
  },
  "xiaomi-redmi-redmi-note-11": {
    mainCameraMp: 50,
    officialColors: ["Graphite Gray", "Twilight Blue", "Star Blue"],
    accentKeywords: ["50mp", "ring perak"],
    shortCue: "warna resmi Graphite Gray/Twilight Blue/Star Blue · tepi lebih datar dari Note 10 · teks kamera 50MP",
  },
  "xiaomi-redmi-redmi-note-11s": {
    mainCameraMp: 108,
    officialColors: ["Graphite Gray", "Twilight Blue", "Pearl White"],
    exclusiveColorKeywords: ["pearl white", "putih mutiara"],
    accentKeywords: ["108mp", "ring perak"],
    shortCue: "warna resmi Graphite Gray/Twilight Blue/Pearl White · teks kamera 108MP",
  },
  "xiaomi-redmi-redmi-note-11-pro": {
    mainCameraMp: 108,
    officialColors: ["Graphite Gray", "Polar White", "Atlantic Blue"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Graphite Gray/Polar White/Atlantic Blue · bodi kotak datar tajam + modul besar 108MP",
  },

  // ===== VIVO =====
  "vivo-y21": {
    mainCameraMp: 13,
    officialColors: ["Diamond Glow", "Midnight Blue"],
    exclusiveColorKeywords: ["diamond glow", "putih berlian"],
    textureKeywords: ["berlian", "diamond"],
    accentKeywords: ["strip perak", "13mp"],
    shortCue: "warna resmi Diamond Glow (pola berlian putih-biru)/Midnight Blue · 2 lensa + strip flash perak bawah",
  },
  "vivo-y21s": {
    mainCameraMp: 50,
    officialColors: ["Midnight Blue", "Pearl White"],
    exclusiveColorKeywords: ["pearl white", "putih mutiara"],
    accentKeywords: ["50mp", "strip perak"],
    shortCue: "warna resmi Midnight Blue/Pearl White · 3 lensa + teks 50MP + strip flash perak bawah",
  },
  "vivo-y33s": {
    mainCameraMp: 50,
    officialColors: ["Midday Dream", "Mirror Black"],
    exclusiveColorKeywords: ["midday dream", "gradasi oranye", "oranye biru", "pelangi"],
    accentKeywords: ["50mp", "strip perak"],
    shortCue: "warna resmi Midday Dream (gradasi oranye-biru-hijau)/Mirror Black · 3 lensa + teks 50MP + strip flash perak bawah",
  },
  "vivo-y15s": {
    mainCameraMp: 13,
    officialColors: ["Wave Green", "Mystic Blue"],
    exclusiveColorKeywords: ["wave green", "hijau gelombang"],
    textureKeywords: ["garis horizontal", "ribbed", "gelombang"],
    shortCue: "warna resmi Wave Green/Mystic Blue · tekstur garis horizontal halus + pulau hitam kompak 2 lensa",
  },

  // ===== TECNO =====
  "tecno-spark-10-pro": {
    mainCameraMp: 50,
    officialColors: ["Starry Black", "Pearl White"],
    textureKeywords: ["kaca matte", "starry glass", "kaca"],
    accentKeywords: ["50mp", "titik sensor", "tecno spark"],
    shortCue: "warna resmi Starry Black/Pearl White (punggung kaca) · 50MP AI CAMERA + titik sensor kecil di atas ring flash",
  },
  "tecno-spark-20": {
    mainCameraMp: 50,
    officialColors: ["Gravity Black", "Cyber White", "Magic Skin Blue", "Neon Gold"],
    exclusiveColorKeywords: ["magic skin blue", "kulit biru", "neon gold"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Gravity Black/Cyber White/Magic Skin Blue (kulit biru)/Neon Gold · teks kamera 50MP",
  },
  "tecno-spark-20-pro": {
    mainCameraMp: 108,
    officialColors: ["Moonlit Black", "Frosty Ivory", "Sunset Blush", "Magic Skin 2.0 Green"],
    exclusiveColorKeywords: ["magic skin green", "kulit hijau", "sunset blush"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Moonlit Black/Frosty Ivory/Sunset Blush/Magic Skin 2.0 Green (kulit hijau) · teks kamera 108MP",
  },
  "tecno-spark-go-2024": {
    mainCameraMp: 13,
    officialColors: ["Gravity Black", "Mystery White", "Alpenglow Gold", "Magic Skin"],
    accentKeywords: ["13mp"],
    shortCue: "warna resmi Gravity Black/Mystery White/Alpenglow Gold · teks kamera 13MP (bukan 50MP/108MP)",
  },

  // ===== IPHONE =====
  "iphone-13": {
    officialColors: ["Pink", "Blue tua", "Midnight", "Starlight", "Green tua", "Red"],
    exclusiveColorKeywords: ["green tua", "hijau tua", "dark green", "pink pucat"],
    textureKeywords: ["kaca mengilap", "glossy"],
    shortCue: "kaca belakang MENGILAP (glossy) · warna resmi Pink/Blue tua/Green tua/Midnight/Starlight/Red",
  },
  "iphone-14": {
    officialColors: ["Purple muda", "Blue pastel", "Yellow cerah", "Midnight", "Starlight", "Red"],
    exclusiveColorKeywords: ["purple", "ungu muda", "yellow", "kuning cerah"],
    textureKeywords: ["kaca mengilap", "glossy"],
    shortCue: "kaca belakang MENGILAP (glossy) · warna khas Purple muda/Blue pastel/Yellow cerah/Midnight/Starlight/Red",
  },
  "iphone-15": {
    officialColors: ["Pink pastel", "Blue pucat", "Green pastel", "Yellow pastel", "Black matte"],
    textureKeywords: ["kaca matte", "frosted", "buram", "doff"],
    shortCue: "kaca belakang MATTE BURAM (frosted glass, BUKAN mengilap seperti 13/14) · warna pastel lembut",
  },
  "iphone-11-pro": {
    officialColors: ["Midnight Green", "Space Gray", "Silver", "Gold"],
    exclusiveColorKeywords: ["midnight green", "hijau tua"],
    hasLidar: false,
    shortCue: "tepi MELENGKUNG · TANPA titik hitam sensor LiDAR di kanan bawah pulau kamera · warna khas Midnight Green",
  },
  "iphone-12-pro": {
    officialColors: ["Pacific Blue", "Graphite", "Silver", "Gold"],
    exclusiveColorKeywords: ["pacific blue", "biru gelap", "biru tua"],
    hasLidar: true,
    shortCue: "tepi datar + ada sensor LiDAR · pulau kamera lebih kecil dari 13/14 Pro · warna khas Pacific Blue",
  },
  "iphone-13-pro": {
    officialColors: ["Sierra Blue", "Alpine Green", "Graphite", "Gold", "Silver"],
    exclusiveColorKeywords: ["sierra blue", "biru langit", "alpine green", "hijau alpine"],
    hasLidar: true,
    shortCue: "tepi datar + LiDAR · pulau kamera sedang-besar · warna khas Sierra Blue / Alpine Green",
  },
  "iphone-14-pro": {
    officialColors: ["Deep Purple", "Space Black", "Gold", "Silver"],
    exclusiveColorKeywords: ["deep purple", "ungu tua", "ungu gelap"],
    hasLidar: true,
    shortCue: "tepi datar + LiDAR · pulau kamera sangat besar · warna khas Deep Purple (ungu gelap)",
  },
  "iphone-15-pro": {
    officialColors: ["Natural Titanium", "Blue Titanium", "White Titanium", "Black Titanium"],
    exclusiveColorKeywords: ["natural titanium", "blue titanium", "titanium biru"],
    accentKeywords: ["titanium"],
    hasLidar: true,
    shortCue: "bingkai TITANIUM doff (bukan baja mengilap) · warna khas Natural Titanium / Blue Titanium",
  },
  "iphone-16-pro": {
    officialColors: ["Desert Titanium", "Natural Titanium", "White Titanium", "Black Titanium"],
    exclusiveColorKeywords: ["desert titanium", "perunggu pasir", "titanium emas"],
    accentKeywords: ["camera control", "titanium"],
    hasLidar: true,
    shortCue: "bingkai titanium doff + tombol Camera Control cekung kanan bawah · warna khas Desert Titanium (perunggu pasir)",
  },
};

export function getModelMicroProfile(brand: string, modelName: string): ModelMicroProfile | null {
  const key = slug(`${brand}-${modelName}`);
  return MODEL_MICRO_PROFILES[key] ?? null;
}

export function getModelMicroCue(brand: string, modelName: string): string {
  const profile = getModelMicroProfile(brand, modelName);
  return profile ? ` · detail mikro: ${profile.shortCue}` : "";
}

const KNOWN_MAIN_MPS = new Set([8, 12, 13, 16, 32, 48, 50, 64, 108, 200]);

export function extractObservedMainMp(text: string): number | null {
  if (!text) return null;
  const matches = [...text.matchAll(/\b(8|12|13|16|32|48|50|64|108|200)\s*mp\b/gi)];
  if (!matches.length) return null;
  // Prefer the largest valid MP printed near the camera (e.g. "50MP" over "2MP macro").
  let best = 0;
  for (const m of matches) {
    const val = Number(m[1]);
    if (KNOWN_MAIN_MPS.has(val) && val > best) best = val;
  }
  return best > 0 ? best : null;
}

export type MicroDetailEvidence = {
  backColor?: string | null;
  microDetails?: string | null;
  cameraText?: string | null;
  ocrText?: string | null;
  backDesign?: string | null;
  backFinish?: string | null;
  visualReasoning?: string | null;
};

export function scoreMicroDetailTieBreaker(
  evidence: MicroDetailEvidence,
  brand: string,
  modelName: string,
): { delta: number; matchedCues: string[]; mismatchNote: string | null } {
  const profile = getModelMicroProfile(brand, modelName);
  if (!profile) return { delta: 0, matchedCues: [], mismatchNote: null };

  const mpSource = `${evidence.cameraText ?? ""} ${evidence.ocrText ?? ""} ${evidence.microDetails ?? ""}`;
  const observedMp = extractObservedMainMp(mpSource);

  const detailBlob = `${evidence.backColor ?? ""} ${evidence.microDetails ?? ""} ${evidence.backDesign ?? ""} ${evidence.backFinish ?? ""} ${evidence.cameraText ?? ""} ${evidence.visualReasoning ?? ""}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  let delta = 0;
  const matchedCues: string[] = [];
  let mismatchNote: string | null = null;

  // 1) Legible camera MP stamp (strong hardware tie-breaker among twin siblings).
  if (observedMp !== null && profile.mainCameraMp !== undefined) {
    if (observedMp === profile.mainCameraMp) {
      delta += 0.07;
      matchedCues.push(`teks kamera ${observedMp}MP cocok`);
    } else {
      delta -= 0.08;
      mismatchNote = `kamera katalog ${profile.mainCameraMp}MP, terbaca ${observedMp}MP`;
    }
  }

  // 2) Binary micro-hardware accents (Key Island on Samsung, LiDAR dot on iPhone Pro).
  if (profile.hasKeyIsland !== undefined && detailBlob.includes("key island")) {
    const negKeyIsland = /(?:tanpa|tidak ada|no|without)\s+key island/i.test(detailBlob);
    if (!negKeyIsland) {
      if (profile.hasKeyIsland) {
        delta += 0.06;
        matchedCues.push("ada Key Island");
      } else {
        delta -= 0.06;
        if (!mismatchNote) mismatchNote = "katalog tanpa tonjolan Key Island";
      }
    } else if (!profile.hasKeyIsland) {
      delta += 0.04;
      matchedCues.push("tanpa Key Island");
    } else {
      delta -= 0.05;
    }
  }

  if (profile.hasLidar !== undefined && detailBlob.includes("lidar")) {
    const negLidar = /(?:tanpa|tidak ada|no|without)\s+(?:sensor\s+)?lidar/i.test(detailBlob);
    if (!negLidar) {
      if (profile.hasLidar) {
        delta += 0.05;
        matchedCues.push("ada sensor LiDAR");
      } else {
        delta -= 0.07;
        if (!mismatchNote) mismatchNote = "katalog tanpa sensor LiDAR";
      }
    } else if (!profile.hasLidar) {
      delta += 0.05;
      matchedCues.push("tanpa sensor LiDAR");
    } else {
      delta -= 0.06;
    }
  }

  // 3) Surface texture & small accents (vegan leather, diamond cut, two-tone, frosted matte glass, gold rim, etc.).
  if (profile.textureKeywords?.length) {
    const hitTexture = profile.textureKeywords.find((kw) => detailBlob.includes(kw));
    if (hitTexture) {
      delta += 0.045;
      matchedCues.push(`tekstur ${hitTexture}`);
    }
  }
  if (profile.accentKeywords?.length) {
    const hitAccent = profile.accentKeywords.find((kw) => !kw.endsWith("mp") && kw !== "key island" && detailBlob.includes(kw));
    if (hitAccent) {
      delta += 0.04;
      matchedCues.push(`aksen ${hitAccent}`);
    }
  }

  // 4) Exclusive official colorway tie-breaker (gentle positive signal ONLY; never hard-vetoes a model).
  const colorBlob = `${evidence.backColor ?? ""} ${evidence.microDetails ?? ""} ${evidence.backDesign ?? ""}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  if (colorBlob && profile.exclusiveColorKeywords?.length) {
    const hitColor = profile.exclusiveColorKeywords.find((kw) => colorBlob.includes(kw));
    if (hitColor) {
      delta += 0.045;
      matchedCues.push(`warna khas (${hitColor})`);
    }
  }

  return {
    delta: Number(Math.max(-0.10, Math.min(0.12, delta)).toFixed(3)),
    matchedCues,
    mismatchNote,
  };
}
