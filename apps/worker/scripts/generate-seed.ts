import { writeFile } from "node:fs/promises";
import { rawSpareparts } from "../../mobile/src/features/stoky/parts-seed";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import { extractCompatibilityFromName } from "../src/lib/compatibility";

function sql(value: string | number | null) {
  if (value === null) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${value.replaceAll("'", "''")}'`;
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function normalizeBrandLabel(value: string) {
  const brand = value.trim().toLowerCase();
  if (brand.includes("poco")) return "POCO";
  if (brand.includes("xiaomi") || brand.includes("redmi")) return "Xiaomi / Redmi";
  if (brand.includes("oppo")) return "OPPO";
  if (brand.includes("samsung")) return "Samsung";
  if (brand.includes("vivo")) return "Vivo";
  if (brand.includes("realme")) return "Realme";
  if (brand.includes("infinix")) return "Infinix";
  if (brand.includes("tecno")) return "Tecno";
  if (brand.includes("itel")) return "itel";
  if (brand.includes("iphone")) return "iPhone";
  return value.trim();
}

const ts = "2026-12-29T00:00:00.000Z";
const statements: string[] = [
  "-- Curated Indonesian popular phone catalog (200+ models with physical back features & model codes) + owner initial sparepart catalog.",
];

const catalogMatchModels = POPULAR_PHONE_MODELS.map((model) => ({
  id: `model-${model.seedKey}`,
  brand: model.brand,
  modelName: model.modelName,
  codes: model.codes.map((c) => c.code),
}));

for (const model of POPULAR_PHONE_MODELS) {
  const modelId = `model-${model.seedKey}`;
  statements.push(
    `INSERT OR IGNORE INTO phone_models (id,brand,model_name,release_year,is_popular_id,seed_key,camera_count,camera_layout,camera_shape,camera_position,camera_module_width_ratio,flash_position,has_back_fingerprint_sensor,fingerprint_position,notes,created_at,updated_at) VALUES (${sql(modelId)},${sql(model.brand)},${sql(model.modelName)},${sql(model.releaseYear)},1,${sql(model.seedKey)},${model.cameraCount},${sql(model.cameraLayout)},${sql(model.cameraShape)},${sql(model.cameraPosition)},${model.cameraModuleWidthRatio},${sql(model.flashPosition)},${model.hasBackFingerprintSensor ? 1 : 0},${sql(model.fingerprintPosition)},${sql(model.notes)},${sql(ts)},${sql(ts)});`,
  );
  for (const item of model.codes) {
    statements.push(
      `INSERT OR IGNORE INTO phone_model_codes (id,phone_model_id,code,code_note,source,created_at) VALUES (${sql(`code-${slug(item.code)}`)},${sql(modelId)},${sql(item.code)},${sql(item.note ?? null)},'seed',${sql(ts)});`,
    );
  }
}

let compatCount = 0;
for (const part of rawSpareparts) {
  const partId = `part-${slug(part.sku)}`;
  const brands = [...new Set(part.phoneBrand.split(/[/|,]/).map(normalizeBrandLabel).filter(Boolean))].join(" / ");
  const supplierCode = part.name.match(/\/(\d+)\s*$/)?.[1] ?? null;
  const state = part.stock <= 0 ? "habis" : part.stock <= part.lowAt || part.stock < part.safeAt ? "menipis" : "aman";
  statements.push(
    `INSERT OR IGNORE INTO spareparts (id,shop,sku,name,category,phone_brands,part_brand,supplier_code,cost_price,sell_price,margin,stock_qty,low_stock_threshold,safe_stock_threshold,stock_status,shelf_location,is_active,created_at,updated_at) VALUES (${sql(partId)},'Kyy',${sql(part.sku)},${sql(part.name)},${sql(part.category)},${sql(brands || null)},${sql(part.partBrand.trim() || null)},${sql(supplierCode)},${part.cost},${part.sell},${part.sell - part.cost},${part.stock},${part.lowAt},${part.safeAt},${sql(state)},'Belum diatur',1,${sql(ts)},${sql(ts)});`,
  );
  const proposals = extractCompatibilityFromName(part.name, catalogMatchModels, brands);
  for (const proposal of proposals) {
    compatCount++;
    statements.push(
      `INSERT OR IGNORE INTO sparepart_compatibility (id,sparepart_id,phone_model_id,note,created_at) VALUES (${sql(`compat-${slug(`${part.sku}-${proposal.modelId}`)}`)},${sql(partId)},${sql(proposal.modelId)},${sql(`Cocok dari nama: ${proposal.matchedToken}`)},${sql(ts)});`,
    );
  }
}

const target = new URL("../migrations/0002_seed_catalog.sql", import.meta.url);
await writeFile(target, `${statements.join("\n")}\n`, "utf8");
console.log(
  `Seed migration generated: ${POPULAR_PHONE_MODELS.length} models, ${rawSpareparts.length} spareparts, ${compatCount} compatibility links.`,
);
