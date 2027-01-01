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
  "infinix-smart-9": {
    mainCameraMp: 13,
    officialColors: ["Metallic Black", "Neo Titanium", "Mint Green", "Sandstone Gold"],
    exclusiveColorKeywords: ["sandstone gold", "neo titanium"],
    accentKeywords: ["13mp"],
    shortCue: "warna resmi Metallic Black/Neo Titanium/Mint Green/Sandstone Gold · 2 lensa vertikal dalam kotak membulat · 13MP",
  },
  "infinix-note-30": {
    mainCameraMp: 64,
    officialColors: ["Obsidian Black", "Interstellar Blue", "Sunset Gold"],
    exclusiveColorKeywords: ["sunset gold", "interstellar blue"],
    accentKeywords: ["64mp"],
    shortCue: "warna resmi Obsidian Black/Interstellar Blue/Sunset Gold · pelat kilap lebar 64MP + flash kotak kecil TANPA cincin Active Halo",
  },
  "infinix-note-30-pro": {
    mainCameraMp: 108,
    officialColors: ["Magic Black", "Variable Gold"],
    exclusiveColorKeywords: ["variable gold"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Magic Black/Variable Gold · pelat lebar 108MP + flash kotak kecil TANPA cincin Active Halo",
  },
  "infinix-note-50": {
    mainCameraMp: 50,
    officialColors: ["Titanium Grey", "Ruby Red", "Mountain Shade", "Shadow Black"],
    exclusiveColorKeywords: ["ruby red", "mountain shade"],
    accentKeywords: ["50mp", "segi delapan", "octagonal"],
    shortCue: "warna resmi Titanium Grey/Ruby Red/Mountain Shade/Shadow Black · pulau SEGI DELAPAN metalik 50MP OIS",
  },
  "infinix-note-50-pro": {
    mainCameraMp: 50,
    officialColors: ["Titanium Grey", "Enchanted Purple", "Racing Edition", "Shadow Black"],
    exclusiveColorKeywords: ["enchanted purple", "ungu", "racing edition"],
    accentKeywords: ["50mp", "segi delapan", "octagonal"],
    shortCue: "warna resmi Titanium Grey/Enchanted Purple/Racing Edition · pulau SEGI DELAPAN metalik 50MP OIS",
  },
  "infinix-hot-50": {
    mainCameraMp: 50,
    officialColors: ["Sleek Black", "Sage Green", "Titanium Grey"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Sleek Black/Sage Green/Titanium Grey · 3 lensa squircle vertikal ramping tepi datar · 50MP",
  },
  "infinix-hot-50i": {
    mainCameraMp: 48,
    officialColors: ["Sleek Black", "Sage Green", "Titanium Grey", "Dreamy Purple"],
    exclusiveColorKeywords: ["dreamy purple"],
    accentKeywords: ["48mp"],
    shortCue: "warna resmi Sleek Black/Sage Green/Titanium Grey/Dreamy Purple · 2 lensa vertikal kotak membulat · 48MP",
  },
  "infinix-hot-50-pro": {
    mainCameraMp: 50,
    officialColors: ["Sleek Black", "Titanium Grey", "Glacier Blue"],
    exclusiveColorKeywords: ["glacier blue"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Sleek Black/Titanium Grey/Glacier Blue · 3 lensa squircle vertikal tepi datar · 50MP",
  },
  "infinix-hot-50-pro-plus": {
    mainCameraMp: 50,
    officialColors: ["Sleek Black", "Titanium Grey", "Dreamy Purple"],
    exclusiveColorKeywords: ["dreamy purple", "ungu"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Sleek Black/Titanium Grey/Dreamy Purple · bodi super tipis 6.8mm TEPI MELENGKUNG · 50MP",
  },
  "infinix-gt-20-pro": {
    mainCameraMp: 108,
    officialColors: ["Mecha Blue", "Mecha Orange", "Mecha Silver"],
    exclusiveColorKeywords: ["mecha blue", "mecha orange", "mecha silver"],
    textureKeywords: ["cyber mecha", "mecha"],
    accentKeywords: ["108mp", "c-led", "mecha loop"],
    shortCue: "desain Cyber Mecha + cincin LED huruf C di punggung · 108MP OIS · warna Mecha Blue/Orange/Silver",
  },
  "infinix-zero-30": {
    mainCameraMp: 108,
    officialColors: ["Rome Green (kulit vegan)", "Golden Hour", "Fantasy Purple", "Sunset Gold"],
    exclusiveColorKeywords: ["rome green", "golden hour"],
    textureKeywords: ["kulit vegan", "vegan leather"],
    accentKeywords: ["108mp", "bingkai emas", "aura light"],
    shortCue: "warna resmi Rome Green (kulit vegan)/Golden Hour/Sunset Gold · bingkai kamera emas + ring flash + tepi melengkung · 108MP",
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
  "oppo-a3x": {
    mainCameraMp: 8,
    officialColors: ["Nebula Red", "Ocean Blue"],
    exclusiveColorKeywords: ["nebula red", "merah nebula"],
    shortCue: "warna resmi Nebula Red/Ocean Blue · kamera 8MP tanpa tulisan 50MP",
  },
  "oppo-a3": {
    mainCameraMp: 50,
    officialColors: ["Starlight White", "Sparkle Black", "Starry Purple"],
    exclusiveColorKeywords: ["starlight white", "starry purple"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Starlight White/Sparkle Black/Starry Purple · kamera 50MP",
  },
  "oppo-a3-pro-5g": {
    mainCameraMp: 50,
    officialColors: ["Moonlight Purple", "Starry Black"],
    exclusiveColorKeywords: ["moonlight purple", "ungu"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Moonlight Purple/Starry Black · pulau persegi panjang 2 lensa vertikal · 50MP",
  },
  "oppo-a5-pro": {
    mainCameraMp: 50,
    officialColors: ["Mocha Brown", "Olive Green", "Flower Pink", "Feather Blue"],
    exclusiveColorKeywords: ["mocha brown", "cokelat", "olive green", "flower pink"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Mocha Brown/Olive Green/Flower Pink/Feather Blue · pulau kotak membulat kiri atas · 50MP",
  },
  "oppo-a17": {
    mainCameraMp: 50,
    officialColors: ["Midnight Black", "Lake Blue", "Sunlight Orange"],
    exclusiveColorKeywords: ["sunlight orange", "lake blue"],
    textureKeywords: ["kulit", "leather-feel", "kulit jeruk"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Midnight Black/Lake Blue/Sunlight Orange · punggung tekstur kulit jeruk + Micro-USB · 50MP",
  },
  "oppo-a60": {
    mainCameraMp: 50,
    officialColors: ["Ripple Blue", "Midnight Purple"],
    exclusiveColorKeywords: ["ripple blue", "gelombang biru", "midnight purple"],
    textureKeywords: ["gelombang", "ripple"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Ripple Blue (efek riak air)/Midnight Purple · modul oval vertikal 2 ring · 50MP",
  },
  "oppo-a79-5g": {
    mainCameraMp: 50,
    officialColors: ["Glowing Green", "Mystery Black", "Dazzling Purple"],
    exclusiveColorKeywords: ["dazzling purple", "bulu", "feather"],
    textureKeywords: ["bulu", "feather", "glowing feather"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Glowing Green/Dazzling Purple (pola bulu berkilau)/Mystery Black · pulau persegi panjang kilap · 50MP",
  },
  "oppo-reno-12-f": {
    mainCameraMp: 50,
    officialColors: ["Amber Orange", "Olive Green", "Matte Grey"],
    exclusiveColorKeywords: ["amber orange", "oranye"],
    accentKeywords: ["halo light", "cosmic ring", "50mp"],
    shortCue: "warna resmi Amber Orange/Olive Green/Matte Grey · modul LINGKARAN besar tengah atas + Halo Light · 50MP",
  },
  "oppo-reno-13-5g": {
    mainCameraMp: 50,
    officialColors: ["Plume White", "Luminous Blue"],
    exclusiveColorKeywords: ["plume white", "luminous blue", "kupu-kupu"],
    textureKeywords: ["kupu-kupu", "butterfly", "plume"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Plume White/Luminous Blue (pola sayap kupu-kupu) · pulau kotak kaca 3 lensa segitiga · 50MP",
  },
  "oppo-reno-13-f": {
    mainCameraMp: 50,
    officialColors: ["Plume Purple", "Graphite Grey", "Luminous Blue"],
    exclusiveColorKeywords: ["plume purple", "ungu kupu-kupu"],
    textureKeywords: ["kupu-kupu", "butterfly", "plume"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Plume Purple/Graphite Grey/Luminous Blue · pulau persegi panjang kiri atas 3 lensa vertikal · 50MP",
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
  "samsung-galaxy-a26-5g": {
    mainCameraMp: 50,
    officialColors: ["Black", "Mint", "Peach Pink"],
    exclusiveColorKeywords: ["peach pink", "mint"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Black/Mint/Peach Pink · modul PIL OVAL hitam menyatu 3 lensa + Key Island + sidik jari samping",
  },
  "samsung-galaxy-a36-5g": {
    mainCameraMp: 50,
    officialColors: ["Awesome Lavender", "Awesome Black", "Awesome White", "Awesome Lime"],
    exclusiveColorKeywords: ["awesome lavender", "lavender"],
    accentKeywords: ["key island"],
    hasKeyIsland: true,
    shortCue: "warna resmi Awesome Lavender/Black/White/Lime · modul PIL OVAL hitam menyatu + punggung kaca + bingkai plastik + Key Island",
  },
  "samsung-galaxy-a56-5g": {
    mainCameraMp: 50,
    officialColors: ["Awesome Lightgray", "Awesome Graphite", "Awesome Olive", "Awesome Pink"],
    exclusiveColorKeywords: ["awesome olive", "awesome pink", "awesome lightgray"],
    accentKeywords: ["key island", "bingkai metal", "aluminium", "garis antena"],
    hasKeyIsland: true,
    shortCue: "warna resmi Awesome Lightgray/Graphite/Olive/Pink · modul PIL OVAL hitam menyatu + bingkai METAL ALUMINIUM bergaris antena + Key Island",
  },
  "samsung-galaxy-s23-ultra": {
    mainCameraMp: 200,
    officialColors: ["Phantom Black", "Cream", "Green", "Lavender"],
    exclusiveColorKeywords: ["lavender", "cream"],
    shortCue: "bodi siku tajam tepi MELENGKUNG (curved display & back) · 4+1 lensa terpisah · warna Cream/Green/Lavender/Black",
  },
  "samsung-galaxy-s24-ultra": {
    mainCameraMp: 200,
    officialColors: ["Titanium Gray", "Titanium Black", "Titanium Violet", "Titanium Yellow"],
    exclusiveColorKeywords: ["titanium violet", "titanium yellow", "titanium gray"],
    accentKeywords: ["titanium"],
    shortCue: "bodi siku tajam TEPI DATAR bingkai Titanium · warna khas Titanium Gray/Violet/Yellow/Black",
  },
  "samsung-galaxy-s25-ultra": {
    mainCameraMp: 200,
    officialColors: ["Titanium Silverblue", "Titanium Black", "Titanium Whitesilver", "Titanium Gray"],
    exclusiveColorKeywords: ["titanium silverblue", "ring hitam tebal"],
    accentKeywords: ["titanium", "ring hitam"],
    shortCue: "sudut sedikit membulat (tidak lancip 90 derajat seperti S24 Ultra) + ring lensa hitam bergerigi tebal · bingkai Titanium",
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
  "realme-c55": {
    mainCameraMp: 64,
    officialColors: ["Sunshower", "Rainy Night"],
    exclusiveColorKeywords: ["sunshower", "emas pelangi", "hujan emas"],
    textureKeywords: ["garis hujan", "sunshower"],
    accentKeywords: ["64mp"],
    shortCue: "warna resmi Sunshower (kuning-emas gradasi garis hujan)/Rainy Night · 2 ring raksasa vertikal · 64MP",
  },
  "realme-c65": {
    mainCameraMp: 50,
    officialColors: ["Starlight Purple", "Starlight Black"],
    exclusiveColorKeywords: ["starlight purple", "ungu"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Starlight Purple/Starlight Black · pulau persegi panjang vertikal ramping · 50MP",
  },
  "realme-c67": {
    mainCameraMp: 108,
    officialColors: ["Sunny Oasis", "Black Rock"],
    exclusiveColorKeywords: ["sunny oasis", "hijau cerah"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Sunny Oasis (hijau garis cahaya)/Black Rock · modul pil oval emas/hitam 2 lensa · 108MP",
  },
  "realme-c75": {
    mainCameraMp: 50,
    officialColors: ["Lightning Gold", "Storm Black"],
    exclusiveColorKeywords: ["lightning gold", "emas"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Lightning Gold/Storm Black · pulau persegi panjang vertikal 3 lubang + tangguh IP69 · 50MP",
  },
  "realme-11": {
    mainCameraMp: 108,
    officialColors: ["Glory Gold", "Dark Glory"],
    exclusiveColorKeywords: ["glory gold", "emas"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Glory Gold/Dark Glory · modul LINGKARAN besar di KIRI ATAS · 108MP",
  },
  "realme-12-5g": {
    mainCameraMp: 108,
    officialColors: ["Twilight Purple", "Woodland Green"],
    exclusiveColorKeywords: ["twilight purple", "woodland green"],
    textureKeywords: ["strip tengah", "jahitan jam"],
    accentKeywords: ["108mp"],
    shortCue: "warna resmi Twilight Purple/Woodland Green · modul LINGKARAN besar TENGAH ATAS + garis vertikal tengah punggung · 108MP",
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
  "xiaomi-redmi-redmi-12": {
    mainCameraMp: 50,
    officialColors: ["Midnight Black", "Sky Blue", "Polar Silver"],
    accentKeywords: ["50mp"],
    shortCue: "punggung KACA datar · 3 lensa segitiga terpisah TANPA pulau (frameless) · 50MP · sidik jari samping",
  },
  "xiaomi-redmi-redmi-13": {
    mainCameraMp: 108,
    officialColors: ["Midnight Black", "Sandy Gold", "Ocean Blue", "Pearl Pink"],
    exclusiveColorKeywords: ["sandy gold", "pearl pink", "ocean blue"],
    accentKeywords: ["108mp"],
    shortCue: "punggung KACA datar · 2 lensa vertikal terpisah + ring flash kanan · teks 108MP · warna Sandy Gold/Ocean Blue/Pearl Pink",
  },
  "xiaomi-redmi-redmi-13c": {
    mainCameraMp: 50,
    officialColors: ["Midnight Black", "Clover Green", "Glacier White", "Navy Blue"],
    exclusiveColorKeywords: ["clover green", "glacier white"],
    accentKeywords: ["50mp"],
    shortCue: "pulau kotak kilap 2 ring besar vertikal kiri + flash kanan · 50MP · warna Clover Green/Glacier White/Black",
  },
  "xiaomi-redmi-redmi-14c": {
    mainCameraMp: 50,
    officialColors: ["Midnight Black", "Sage Green (matte)", "Dreamy Purple", "Starry Blue"],
    exclusiveColorKeywords: ["starry blue", "dreamy purple", "sage green"],
    accentKeywords: ["50mp"],
    shortCue: "modul LINGKARAN besar tengah atas (Stargazer) 4 lubang 2x2 · 50MP · warna Starry Blue/Dreamy Purple/Sage Green",
  },
  "xiaomi-redmi-redmi-note-12": {
    mainCameraMp: 50,
    officialColors: ["Onyx Gray", "Mint Green", "Ice Blue"],
    accentKeywords: ["50mp"],
    shortCue: "pulau persegi panjang kiri atas 3 lensa segitiga · teks 50MP · sidik jari samping",
  },
  "xiaomi-redmi-redmi-note-12s": {
    mainCameraMp: 108,
    officialColors: ["Onyx Black", "Ice Blue", "Pearl Green"],
    exclusiveColorKeywords: ["pearl green"],
    accentKeywords: ["108mp"],
    shortCue: "bodi lebih ringkas 6.43 inci · pulau 3 lensa segitiga · teks 108MP · sidik jari samping",
  },
  "xiaomi-redmi-redmi-note-13": {
    mainCameraMp: 108,
    officialColors: ["Midnight Black", "Mint Green", "Ice Blue", "Ocean Sunset"],
    exclusiveColorKeywords: ["ocean sunset", "oranye sunset"],
    accentKeywords: ["108mp"],
    shortCue: "3 lensa terpisah frameless tanpa pulau kotak · teks 108MP · sidik jari di layar",
  },
  "xiaomi-redmi-redmi-note-13-5g": {
    mainCameraMp: 108,
    officialColors: ["Graphite Black", "Arctic White", "Ocean Teal"],
    exclusiveColorKeywords: ["ocean teal", "arctic white"],
    accentKeywords: ["108mp"],
    shortCue: "pulau KOTAK kilap kiri atas 3 lensa segitiga · teks 108MP · sidik jari samping",
  },
  "xiaomi-redmi-redmi-note-13-pro-5g": {
    mainCameraMp: 200,
    officialColors: ["Midnight Black", "Aurora Purple", "Ocean Teal"],
    exclusiveColorKeywords: ["aurora purple", "pastel blok warna"],
    accentKeywords: ["200mp"],
    shortCue: "pulau kotak kaca terbagi garis grid · teks 200MP · warna Aurora Purple blok warna pastel",
  },
  "xiaomi-redmi-redmi-note-13-pro-plus-5g": {
    mainCameraMp: 200,
    officialColors: ["Midnight Black", "Moonlight White", "Aurora Purple (kulit vegan blok warna)"],
    exclusiveColorKeywords: ["aurora purple", "blok warna"],
    textureKeywords: ["kulit vegan", "blok warna"],
    accentKeywords: ["200mp"],
    shortCue: "tepi MELENGKUNG + 3 lensa terpisah frameless + teks 200MP (Aurora Purple punya blok warna kulit vegan khas)",
  },
  "xiaomi-redmi-redmi-note-14": {
    mainCameraMp: 108,
    officialColors: ["Midnight Black", "Mist Purple", "Lime Green", "Ocean Blue"],
    exclusiveColorKeywords: ["mist purple", "lime green"],
    accentKeywords: ["108mp"],
    shortCue: "pulau kotak membulat kiri atas grid 2x2 (3 lensa + flash) · teks 108MP · tepi datar",
  },
  "xiaomi-redmi-redmi-note-14-5g": {
    mainCameraMp: 108,
    officialColors: ["Midnight Black", "Lavender Purple", "Coral Green"],
    exclusiveColorKeywords: ["lavender purple", "coral green"],
    accentKeywords: ["108mp", "ois"],
    shortCue: "pulau kotak membulat kiri atas grid 2x2 · teks 108MP OIS · warna Lavender Purple/Coral Green",
  },
  "xiaomi-redmi-redmi-note-14-pro-5g": {
    mainCameraMp: 200,
    officialColors: ["Midnight Black", "Lavender Purple (kulit vegan)", "Coral Green"],
    exclusiveColorKeywords: ["lavender purple", "coral green"],
    textureKeywords: ["kulit vegan", "vegan leather"],
    accentKeywords: ["200mp"],
    shortCue: "pulau SQUIRCLE besar TENGAH ATAS grid 2x2 + tepi melengkung · 200MP",
  },
  "xiaomi-redmi-xiaomi-13t": {
    mainCameraMp: 50,
    officialColors: ["Alpine Blue (kulit vegan)", "Meadow Green", "Black"],
    exclusiveColorKeywords: ["alpine blue", "meadow green"],
    accentKeywords: ["leica"],
    shortCue: "pulau kotak hitam kiri atas bertuliskan LEICA · 3 lensa segitiga",
  },
  "xiaomi-redmi-xiaomi-14t": {
    mainCameraMp: 50,
    officialColors: ["Titan Gray", "Titan Blue", "Titan Black", "Lemon Green (kulit vegan)"],
    exclusiveColorKeywords: ["lemon green", "titan gray", "titan blue"],
    accentKeywords: ["leica"],
    shortCue: "pulau kotak sewarna bodi kiri atas 4 ring simetris 2x2 bertuliskan LEICA",
  },

  // ===== POCO =====
  "poco-m6": {
    mainCameraMp: 108,
    officialColors: ["Black", "Purple", "Silver"],
    exclusiveColorKeywords: ["purple", "silver"],
    accentKeywords: ["108mp", "poco"],
    shortCue: "kembaran Redmi 13 dengan logo POCO · 2 lensa terpisah + ring flash · teks 108MP",
  },
  "poco-m6-pro": {
    mainCameraMp: 64,
    officialColors: ["Black", "Blue", "Purple"],
    textureKeywords: ["dua warna", "two-tone"],
    accentKeywords: ["64mp", "ois", "poco"],
    shortCue: "punggung dua warna atas kilap bawah matte + 3 lensa terpisah kiri atas (BUKAN visor hitam penuh) · 64MP OIS",
  },
  "poco-x6-5g": {
    mainCameraMp: 64,
    officialColors: ["Black", "White (marmer)", "Blue"],
    exclusiveColorKeywords: ["marmer", "white"],
    accentKeywords: ["64mp", "ois", "poco"],
    shortCue: "visor hitam lebar atas bertuliskan POCO + grid 2x2 · teks 64MP OIS",
  },
  "poco-x6-pro-5g": {
    mainCameraMp: 64,
    officialColors: ["Yellow (kulit vegan)", "Black", "Grey"],
    exclusiveColorKeywords: ["yellow", "kuning kulit vegan", "kuning"],
    textureKeywords: ["kulit vegan", "vegan leather"],
    accentKeywords: ["64mp", "ois", "poco"],
    shortCue: "visor hitam lebar penuh bertuliskan POCO + grid 2x2 · warna khas POCO Yellow kulit vegan · 64MP OIS",
  },
  "poco-x7-5g": {
    mainCameraMp: 50,
    officialColors: ["Black-Yellow (kulit vegan)", "Green", "Silver"],
    exclusiveColorKeywords: ["black-yellow", "hitam kuning", "kuning"],
    textureKeywords: ["kulit vegan", "dua warna"],
    accentKeywords: ["50mp", "ois", "poco"],
    shortCue: "pulau squircle besar TENGAH ATAS grid 2x2 + bodi melengkung (varian khas kulit vegan hitam-kuning) · 50MP OIS",
  },
  "poco-x7-pro-5g": {
    mainCameraMp: 50,
    officialColors: ["Black-Yellow (kulit vegan)", "Black", "Green"],
    exclusiveColorKeywords: ["black-yellow", "hitam kuning", "ring emas"],
    accentKeywords: ["50mp", "ois", "poco"],
    shortCue: "modul pil vertikal 2 lensa kiri atas berbingkai aksen tipis + punggung dual-tone (khas hitam-kuning) · 50MP OIS",
  },
  "poco-f6": {
    mainCameraMp: 50,
    officialColors: ["Black", "Green", "Titanium"],
    exclusiveColorKeywords: ["titanium"],
    accentKeywords: ["50mp", "ois", "poco"],
    shortCue: "2 ring kamera besar terpisah langsung tanpa pulau + ring LED flash di kanan · 50MP OIS",
  },
  "poco-c65": {
    mainCameraMp: 50,
    officialColors: ["Black", "Blue", "Purple"],
    accentKeywords: ["50mp", "poco"],
    shortCue: "panel visor lebar atas bertuliskan POCO + 2 ring besar vertikal di kiri · 50MP",
  },
  "poco-c75": {
    mainCameraMp: 50,
    officialColors: ["Black", "Gold (marmer)", "Green (marmer)"],
    exclusiveColorKeywords: ["gold", "marmer", "batu alam"],
    textureKeywords: ["marmer", "batu alam"],
    accentKeywords: ["50mp", "poco"],
    shortCue: "lingkaran besar tengah atas 4 lubang 2x2 + logo POCO · varian khas pola marmer Gold/Green · 50MP",
  },
  "poco-c71": {
    mainCameraMp: 32,
    officialColors: ["Power Black", "Cool Blue", "Desert Gold"],
    exclusiveColorKeywords: ["desert gold", "split grid"],
    textureKeywords: ["split grid", "dua pola"],
    accentKeywords: ["32mp", "poco"],
    shortCue: "modul pil oval vertikal 2 lensa kiri atas + punggung split-grid dua tekstur · 32MP",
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
  "vivo-y17s": {
    mainCameraMp: 50,
    officialColors: ["Glitter Purple", "Forest Green"],
    exclusiveColorKeywords: ["glitter purple", "forest green"],
    accentKeywords: ["50mp"],
    shortCue: "warna resmi Glitter Purple/Forest Green · 2 ring kamera besar vertikal kiri atas · 50MP",
  },
  "vivo-y18": {
    mainCameraMp: 50,
    officialColors: ["Coklat Batik", "Biru Ombak", "Hijau Lemon"],
    exclusiveColorKeywords: ["coklat batik", "hijau lemon", "biru ombak"],
    accentKeywords: ["50mp"],
    shortCue: "warna khas Indonesia Coklat Batik/Biru Ombak/Hijau Lemon · 2 ring besar vertikal · 50MP",
  },
  "vivo-y19s": {
    mainCameraMp: 50,
    officialColors: ["Pearl Silver", "Glossy Black", "Glacier Blue"],
    exclusiveColorKeywords: ["pearl silver", "glacier blue"],
    accentKeywords: ["dynamic light", "50mp"],
    shortCue: "warna resmi Pearl Silver/Glossy Black/Glacier Blue · modul persegi panjang vertikal + cincin Dynamic Light · 50MP",
  },
  "vivo-y28": {
    mainCameraMp: 50,
    officialColors: ["Oranye Senja (Gleaming Orange)", "Hijau Zamrud (Agate Green)"],
    exclusiveColorKeywords: ["oranye senja", "gleaming orange", "hijau zamrud"],
    accentKeywords: ["dynamic light", "50mp"],
    shortCue: "warna khas Oranye Senja/Hijau Zamrud · modul persegi panjang + cincin lampu Dynamic Light · 50MP",
  },
  "vivo-y29": {
    mainCameraMp: 50,
    officialColors: ["Putih Marmer", "Cokelat Cendana"],
    exclusiveColorKeywords: ["putih marmer", "cokelat cendana", "marmer"],
    textureKeywords: ["marmer", "marble"],
    accentKeywords: ["dynamic light", "50mp"],
    shortCue: "warna khas Indonesia Putih Marmer/Cokelat Cendana · modul vertikal + cincin Dynamic Light · 50MP",
  },
  "vivo-y100": {
    mainCameraMp: 50,
    officialColors: ["Ungu Anggrek (kulit vegan)", "Hitam Onyx", "Hijau Semilir"],
    exclusiveColorKeywords: ["ungu anggrek", "kulit ungu", "hijau semilir"],
    textureKeywords: ["kulit vegan", "color changing"],
    accentKeywords: ["50mp"],
    shortCue: "warna khas Ungu Anggrek (kulit vegan ungu)/Hitam Onyx/Hijau Semilir · 3 lensa vertikal · 50MP",
  },
  "vivo-v30": {
    mainCameraMp: 50,
    officialColors: ["Hijau Khatulistiwa", "Putih Puspa", "Hitam Vulkanik"],
    exclusiveColorKeywords: ["hijau khatulistiwa", "putih puspa"],
    accentKeywords: ["aura light", "50mp"],
    shortCue: "modul persegi panjang tinggi terbagi 2 dengan lampu KOTAK Aura Light besar di paruh bawah · tepi melengkung · 50MP",
  },
  "vivo-v30e": {
    mainCameraMp: 50,
    officialColors: ["Giri Merah", "Banyu Biru"],
    exclusiveColorKeywords: ["giri merah", "merah marun", "banyu biru"],
    accentKeywords: ["aura light", "50mp"],
    shortCue: "modul LINGKARAN besar di KIRI ATAS + ring Aura Light · warna khas Giri Merah/Banyu Biru · 50MP",
  },
  "vivo-v40": {
    mainCameraMp: 50,
    officialColors: ["Chrome Purple", "Ceramic Peach", "Platinum Silver"],
    exclusiveColorKeywords: ["chrome purple", "ceramic peach"],
    accentKeywords: ["zeiss", "aura light", "50mp"],
    shortCue: "modul pil oval vertikal bertuliskan ZEISS + ring Aura Light bulat di bawahnya · tepi melengkung · 50MP",
  },
  "vivo-v40-lite": {
    mainCameraMp: 50,
    officialColors: ["Titanium Silver", "Pearl Violet", "Carbon Black"],
    exclusiveColorKeywords: ["pearl violet", "titanium silver"],
    accentKeywords: ["aura light", "50mp"],
    shortCue: "modul pil vertikal bingkai bergerigi tipis + ring Aura Light bulat di bawahnya (TANPA logo ZEISS) · tepi datar · 50MP",
  },
  "vivo-v50": {
    mainCameraMp: 50,
    officialColors: ["Harmony Red", "Blissful Purple", "Solid Black"],
    exclusiveColorKeywords: ["harmony red", "merah tua", "blissful purple"],
    accentKeywords: ["zeiss", "aura light", "50mp"],
    shortCue: "modul pil oval vertikal bertuliskan ZEISS + ring Aura Light besar · warna khas Harmony Red/Blissful Purple · 50MP",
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
  "tecno-spark-30c": {
    mainCameraMp: 48,
    officialColors: ["Orbit Black", "Orbit White", "Magic Skin 3.0 Green"],
    exclusiveColorKeywords: ["magic skin", "orbit white"],
    accentKeywords: ["48mp"],
    shortCue: "modul LINGKARAN besar tengah atas 4 lubang 2x2 · 48MP · warna Orbit Black/White/Magic Skin Green",
  },
  "tecno-spark-30-pro": {
    mainCameraMp: 108,
    officialColors: ["Obsidian Edge", "Arctic Glow", "Optimus Prime Edition"],
    exclusiveColorKeywords: ["optimus prime", "transformers", "arctic glow"],
    accentKeywords: ["108mp"],
    shortCue: "modul LINGKARAN bergerigi di KIRI ATAS (off-center) · 108MP · ada edisi Transformers Optimus Prime",
  },
  "tecno-camon-30": {
    mainCameraMp: 50,
    officialColors: ["Iceland Basaltic Dark", "Uyuni Salt White", "Sahara Sand Brown (kulit vegan)"],
    exclusiveColorKeywords: ["sahara sand", "cokelat kulit", "titik merah"],
    textureKeywords: ["kulit vegan", "marmer"],
    accentKeywords: ["titik merah", "red dot", "50mp", "ois"],
    shortCue: "modul LINGKARAN rangefinder KIRI ATAS + titik lampu indikator MERAH kecil di sampingnya · 50MP OIS",
  },
  "tecno-pova-6": {
    mainCameraMp: 108,
    officialColors: ["Interstellar Blue", "Comet Green", "Meteorite Grey"],
    exclusiveColorKeywords: ["comet green", "interstellar blue"],
    textureKeywords: ["mecha", "transparan"],
    accentKeywords: ["108mp", "miniled", "arc interface"],
    shortCue: "pelat mecha lebar atas dengan lampu MiniLED + desain belakang transparan mecha · 108MP",
  },

  // ===== ITEL =====
  "itel-s23-plus": {
    mainCameraMp: 50,
    officialColors: ["Lake Cyan", "Elemental Blue"],
    exclusiveColorKeywords: ["lake cyan", "cyan"],
    accentKeywords: ["50mp"],
    shortCue: "modul LINGKARAN besar KIRI ATAS + layar/bodi MELENGKUNG tipis · warna Lake Cyan/Elemental Blue · 50MP",
  },
  "itel-s24": {
    mainCameraMp: 108,
    officialColors: ["Dawn White", "Coastline Blue", "Starry Black"],
    exclusiveColorKeywords: ["dawn white", "coastline blue"],
    accentKeywords: ["108mp"],
    shortCue: "modul LINGKARAN besar tengah atas 2x2 · teks 108MP · warna Dawn White (berubah warna terkena UV)/Coastline Blue",
  },
  "itel-rs4": {
    mainCameraMp: 50,
    officialColors: ["Silvery White", "Elegant Beige", "Lurex Black"],
    exclusiveColorKeywords: ["elegant beige", "racing", "silvery white"],
    accentKeywords: ["50mp"],
    shortCue: "modul LINGKARAN besar tengah atas 2x2 bergaya balap · teks 50MP · warna Silvery White/Elegant Beige/Lurex Black",
  },
  "itel-s25-ultra": {
    mainCameraMp: 50,
    officialColors: ["Meteor Titanium", "Bromo Black", "Komodo Ocean"],
    exclusiveColorKeywords: ["komodo ocean", "meteor titanium"],
    accentKeywords: ["50mp"],
    shortCue: "3 lensa vertikal terpisah frameless (gaya Samsung S24) + tepi MELENGKUNG tipis · warna Komodo Ocean/Titanium · 50MP",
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
  "iphone-11": {
    officialColors: ["Black", "White", "Green mint", "Yellow", "Purple", "Red"],
    textureKeywords: ["kaca mengilap", "glossy"],
    shortCue: "tepi MELENGKUNG + 2 lensa VERTIKAL sejajar dalam kotak · kaca belakang mengilap",
  },
  "iphone-12": {
    officialColors: ["Black", "White", "Red", "Green", "Blue", "Purple"],
    textureKeywords: ["kaca mengilap", "glossy"],
    shortCue: "tepi DATAR kotak + 2 lensa VERTIKAL sejajar (bukan diagonal seperti iPhone 13/14) · kaca mengilap",
  },
  "iphone-16": {
    officialColors: ["Ultramarine", "Teal", "Pink", "White", "Black"],
    exclusiveColorKeywords: ["ultramarine", "teal"],
    textureKeywords: ["kaca matte", "frosted"],
    accentKeywords: ["camera control"],
    shortCue: "modul PIL OVAL vertikal 2 lensa + flash di kanan + tombol Camera Control · warna khas Ultramarine/Teal",
  },
  "iphone-16e": {
    officialColors: ["Black matte", "White matte"],
    textureKeywords: ["kaca matte", "frosted"],
    shortCue: "bodi kotak TEPI DATAR + 1 lensa tunggal kiri atas + kaca belakang matte buram · hanya Black/White",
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
