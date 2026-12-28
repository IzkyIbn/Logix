import { rawSpareparts } from "./parts-seed";

export type PhoneModel = {
  id: string;
  brand: string;
  name: string;
  year: number;
  code: string;
  cameras: string;
  variants?: string[];
  note?: string;
  photoUri?: string;
};

export type Sparepart = {
  id: string;
  sku: string;
  name: string;
  category: string;
  phoneBrands: string[];
  partBrand: string;
  stock: number;
  lowAt: number;
  safeAt: number;
  cost: number;
  sell: number;
  rack: string;
  supplierCode: string;
};

export const phoneBrands = [
  "Samsung",
  "Xiaomi / Redmi",
  "POCO",
  "OPPO",
  "Vivo",
  "Realme",
  "Infinix",
  "Tecno",
  "itel",
  "iPhone",
  "Advan",
  "Honor",
  "Polytron",
  "ASUS",
  "Huawei",
  "Nokia",
  "Motorola",
  "ZTE",
];

export const phoneModels: PhoneModel[] = [
  { id: "m1", brand: "Xiaomi / Redmi", name: "Redmi Note 10", year: 2021, code: "M2101K7AG", cameras: "4 lensa · modul persegi" },
  { id: "m2", brand: "Samsung", name: "Galaxy A12", year: 2020, code: "SM-A125F", cameras: "4 lensa · modul kotak" },
  { id: "m3", brand: "Samsung", name: "Galaxy A02", year: 2021, code: "SM-A022F", cameras: "2 lensa · modul persegi" },
  { id: "m4", brand: "OPPO", name: "A3s", year: 2018, code: "CPH1853", cameras: "2 lensa · susun vertikal" },
  { id: "m5", brand: "Vivo", name: "Y20", year: 2020, code: "V2027", cameras: "3 lensa · modul persegi" },
  { id: "m6", brand: "Realme", name: "C35", year: 2022, code: "RMX3511", cameras: "3 lensa · modul vertikal" },
  { id: "m7", brand: "Infinix", name: "Smart 5", year: 2020, code: "X657", cameras: "2 lensa · modul persegi" },
  { id: "m8", brand: "POCO", name: "M4 Pro 4G", year: 2022, code: "2201117PG", cameras: "3 lensa · modul lebar" },
  { id: "m9", brand: "Tecno", name: "Spark 20C", year: 2023, code: "BG7", cameras: "2 lensa · modul persegi" },
  { id: "m10", brand: "itel", name: "A05s", year: 2023, code: "A663L", cameras: "2 lensa · modul vertikal" },
  { id: "m11", brand: "iPhone", name: "11", year: 2019, code: "A2221", cameras: "2 lensa · modul kotak" },
  { id: "m12", brand: "Advan", name: "G9", year: 2020, code: "8001", cameras: "3 lensa · modul kotak" },
  { id: "m13", brand: "Xiaomi / Redmi", name: "Redmi Note 10S", year: 2021, code: "M2101K7BNY", cameras: "4 lensa · modul persegi" },
  { id: "m14", brand: "Xiaomi / Redmi", name: "Redmi Note 11", year: 2022, code: "2201117TG", cameras: "4 lensa · modul persegi" },
  { id: "m15", brand: "Xiaomi / Redmi", name: "Redmi Note 12", year: 2023, code: "23021RAAEG", cameras: "3 lensa · modul persegi" },
  { id: "m16", brand: "Xiaomi / Redmi", name: "Redmi 9A", year: 2020, code: "M2006C3LG", cameras: "1 lensa · modul kecil" },
  { id: "m17", brand: "Xiaomi / Redmi", name: "Redmi 12C", year: 2023, code: "22120RN86G", cameras: "2 lensa · modul persegi" },
  { id: "m18", brand: "Xiaomi / Redmi", name: "Redmi 13C", year: 2023, code: "23100RN82L", cameras: "3 lensa · modul persegi" },
  { id: "m19", brand: "POCO", name: "X3 Pro", year: 2021, code: "M2102J20SG", cameras: "4 lensa · modul tengah" },
  { id: "m20", brand: "POCO", name: "C65", year: 2023, code: "2310FPCA4G", cameras: "3 lensa · modul persegi" },
  { id: "m21", brand: "Samsung", name: "Galaxy A05", year: 2023, code: "SM-A055F", cameras: "2 lensa · susun vertikal" },
  { id: "m22", brand: "Samsung", name: "Galaxy A15", year: 2023, code: "SM-A155F", cameras: "3 lensa · susun vertikal" },
  { id: "m23", brand: "Samsung", name: "Galaxy A24", year: 2023, code: "SM-A245F", cameras: "4 lensa · susun vertikal" },
  { id: "m24", brand: "Samsung", name: "Galaxy A32", year: 2021, code: "SM-A325F", cameras: "4 lensa · modul persegi" },
  { id: "m25", brand: "Samsung", name: "Galaxy A52", year: 2021, code: "SM-A525F", cameras: "4 lensa · modul persegi" },
  { id: "m26", brand: "OPPO", name: "A16", year: 2021, code: "CPH2269", cameras: "3 lensa · modul persegi" },
  { id: "m27", brand: "OPPO", name: "A17", year: 2022, code: "CPH2477", cameras: "2 lensa · susun vertikal" },
  { id: "m28", brand: "OPPO", name: "A18", year: 2023, code: "CPH2591", cameras: "2 lensa · susun vertikal" },
  { id: "m29", brand: "OPPO", name: "A54", year: 2021, code: "CPH2239", cameras: "4 lensa · modul persegi" },
  { id: "m30", brand: "OPPO", name: "A57", year: 2022, code: "CPH2387", cameras: "2 lensa · modul persegi" },
  { id: "m31", brand: "Vivo", name: "Y02", year: 2022, code: "V2217", cameras: "2 lensa · susun vertikal" },
  { id: "m32", brand: "Vivo", name: "Y12", year: 2019, code: "1904", cameras: "3 lensa · susun vertikal" },
  { id: "m33", brand: "Vivo", name: "Y12s", year: 2020, code: "V2026", cameras: "2 lensa · susun vertikal" },
  { id: "m34", brand: "Vivo", name: "Y21", year: 2021, code: "V2111", cameras: "2 lensa · modul persegi" },
  { id: "m35", brand: "Vivo", name: "Y22", year: 2022, code: "V2207", cameras: "2 lensa · modul persegi" },
  { id: "m36", brand: "Vivo", name: "Y27", year: 2023, code: "V2249", cameras: "2 lensa · modul persegi" },
  { id: "m37", brand: "Realme", name: "2", year: 2018, code: "RMX1805", cameras: "2 lensa · modul horizontal" },
  { id: "m38", brand: "Realme", name: "C21Y", year: 2021, code: "RMX3261", cameras: "3 lensa · modul persegi" },
  { id: "m39", brand: "Realme", name: "C53", year: 2023, code: "RMX3760", cameras: "2 lensa · modul persegi" },
  { id: "m40", brand: "Realme", name: "C55", year: 2023, code: "RMX3710", cameras: "2 lensa · modul persegi" },
  { id: "m41", brand: "Infinix", name: "Hot 30i", year: 2023, code: "X669C", cameras: "2 lensa · modul persegi" },
  { id: "m42", brand: "Infinix", name: "Hot 40i", year: 2023, code: "X6528", cameras: "2 lensa · modul persegi" },
  { id: "m43", brand: "Tecno", name: "Spark Go 2024", year: 2023, code: "BG6", cameras: "2 lensa · modul persegi" },
  { id: "m44", brand: "Tecno", name: "Spark 10C", year: 2023, code: "KI5q", cameras: "2 lensa · modul persegi" },
  { id: "m45", brand: "itel", name: "A70", year: 2023, code: "A665L", cameras: "2 lensa · modul persegi" },
  { id: "m46", brand: "itel", name: "P55", year: 2023, code: "P661L", cameras: "2 lensa · modul persegi" },
  { id: "m47", brand: "iPhone", name: "12", year: 2020, code: "A2403", cameras: "2 lensa · modul kotak" },
  { id: "m48", brand: "iPhone", name: "13", year: 2021, code: "A2633", cameras: "2 lensa · modul kotak" },
  { id: "m49", brand: "Advan", name: "G5", year: 2020, code: "9501", cameras: "3 lensa · modul vertikal" },
  { id: "m50", brand: "Honor", name: "X8", year: 2022, code: "TFY-LX2", cameras: "4 lensa · modul persegi" },
  { id: "m51", brand: "Polytron", name: "Rocket T6", year: 2015, code: "R2507", cameras: "1 lensa · modul kecil" },
  { id: "m52", brand: "ASUS", name: "Zenfone Max Pro M1", year: 2018, code: "ZB601KL", cameras: "2 lensa · modul vertikal" },
  { id: "m53", brand: "Huawei", name: "Nova 5T", year: 2019, code: "YAL-L21", cameras: "4 lensa · modul vertikal" },
  { id: "m54", brand: "Nokia", name: "G20", year: 2021, code: "TA-1336", cameras: "4 lensa · modul bulat" },
  { id: "m55", brand: "Motorola", name: "Moto G54", year: 2023, code: "XT2343", cameras: "2 lensa · modul vertikal" },
  { id: "m56", brand: "ZTE", name: "Blade A71", year: 2021, code: "ZTE A7030", cameras: "3 lensa · modul vertikal" },
];

export const categories = ["anti gores", "Fleksibel", "LCD", "Papan Cas", "Tombol Luar", "Baterai", "IC", "Casing", "Aksesoris"];
export const customFolders: string[] = [];

function normalizeBrand(value: string) {
  const brand = value.trim().toLowerCase();
  if (brand.includes("poco")) return "POCO";
  if (brand.includes("xiaomi") || brand.includes("redmi")) return "Xiaomi / Redmi";
  if (brand.includes("oppo")) return "OPPO";
  const match = phoneBrands.find((item) => item.toLowerCase() === brand);
  return match ?? value.trim();
}

export const spareparts: Sparepart[] = rawSpareparts.map((item) => ({
  id: item.sku,
  sku: item.sku,
  name: item.name,
  category: item.category,
  phoneBrands: [...new Set(item.phoneBrand.split(/[\/|,]/).map(normalizeBrand))],
  partBrand: item.partBrand.trim(),
  stock: item.stock,
  lowAt: item.lowAt,
  safeAt: item.safeAt,
  cost: item.cost,
  sell: item.sell,
  rack: "Belum diatur",
  supplierCode: item.name.match(/\/(\d+)\s*$/)?.[1] ?? "",
}));

export const serviceItems = [
  { id: "s1", name: "Ganti LCD", detail: "Tarif standar", price: 150000 },
  { id: "s2", name: "Pemeriksaan perangkat", detail: "Gratis", price: 0 },
  { id: "s3", name: "Ganti baterai", detail: "Tarif standar", price: 75000 },
  { id: "s4", name: "Servis konektor", detail: "Tarif standar", price: 85000 },
  { id: "s5", name: "Flash software", detail: "Tarif standar", price: 60000 },
];

export const transactions = [
  { id: "t1", invoice: "INV-20261226-0268", customer: "Rizky Maulana", model: "Redmi Note 10", total: 335000, status: "Lunas", time: "09:14" },
  { id: "t2", invoice: "INV-20261226-0267", customer: "Siti Rahma", model: "Galaxy A12", total: 245000, status: "Belum bayar", time: "08:52" },
  { id: "t3", invoice: "INV-20261225-0266", customer: "Budi Santoso", model: "OPPO A3s", total: 120000, status: "Lunas", time: "Kemarin" },
  { id: "t4", invoice: "INV-20261225-0265", customer: "Dina Putri", model: "Vivo Y20", total: 175000, status: "Batal", time: "Kemarin" },
];

export const customers = [
  { name: "Rizky Maulana", phone: "0812 3456 7890", visits: 4, last: "Hari ini" },
  { name: "Siti Rahma", phone: "0813 2244 6655", visits: 2, last: "Hari ini" },
  { name: "Budi Santoso", phone: "0812 9000 1133", visits: 7, last: "Kemarin" },
  { name: "Dina Putri", phone: "0857 6000 7821", visits: 1, last: "25 Des 2026" },
];

export const weekSales = [
  { day: "SEN", total: 1450000 },
  { day: "SEL", total: 1820000 },
  { day: "RAB", total: 1590000 },
  { day: "KAM", total: 2210000 },
  { day: "JUM", total: 1760000 },
  { day: "SAB", total: 2480000 },
  { day: "MIN", total: 1910000 },
];

export function stockStatus(part: Sparepart) {
  if (part.stock <= 0) return "Habis" as const;
  if (part.stock < part.safeAt) return "Menipis" as const;
  return "Aman" as const;
}

export function rupiah(value: number) {
  return `Rp ${Math.round(value).toLocaleString("id-ID")}`;
}

export function findParts(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return spareparts.filter((part) => `${part.name} ${part.sku} ${part.category} ${part.phoneBrands.join(" ")} ${part.partBrand} ${part.supplierCode}`.toLowerCase().includes(q));
}
