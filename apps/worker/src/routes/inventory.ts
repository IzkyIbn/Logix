import * as XLSX from "@e965/xlsx";
import { Hono } from "hono";
import { z } from "zod";
import { requireAuth, requireTrustedOrigin, shopIdOf } from "../lib/auth";
import { extractCompatibilityFromName } from "../lib/compatibility";
import { fail, id, now, parseJson } from "../lib/http";
import type { AppEnv } from "../types";

const partSchema = z
  .object({
    shop: z.string().trim().max(120).nullable().optional(),
    sku: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(1000),
    category: z.string().trim().min(1).max(100),
    phoneBrands: z.string().trim().max(240).nullable().optional(),
    partBrand: z.string().trim().max(160).nullable().optional(),
    costPrice: z.number().int().min(0),
    sellPrice: z.number().int().min(0).default(0),
    stockQty: z.number().int().min(0),
    lowStockThreshold: z.number().int().min(0).default(1),
    safeStockThreshold: z.number().int().min(0).default(2),
    shelfLocation: z.string().trim().max(120).nullable().optional(),
  })
  .strict();

const patchPartSchema = partSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Isi minimal satu kolom.");

const movementSchema = z
  .object({
    sparepartId: z.string().min(1).max(120),
    movementType: z.enum(["in", "out", "return", "adjust"]),
    qty: z.number().int().min(0).max(100000),
    unitCost: z.number().int().min(0).optional(),
    updateCostPrice: z.boolean().optional(),
    supplier: z.string().trim().max(160).optional(),
    reason: z.string().trim().max(240).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

const compatibilitySchema = z
  .object({
    modelIds: z.array(z.string().min(1).max(120)).max(300),
    note: z.string().trim().max(240).optional(),
  })
  .strict();

const batchCompatibilitySchema = z
  .object({
    entries: z
      .array(
        z
          .object({
            sparepartId: z.string().min(1).max(120),
            modelIds: z.array(z.string().min(1).max(120)).max(300),
            note: z.string().trim().max(240).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict();

const extractCompatibilitySchema = z
  .object({
    sparepartIds: z.array(z.string().min(1).max(120)).max(200).optional(),
    name: z.string().trim().min(1).max(1000).optional(),
    phoneBrands: z.string().trim().max(240).nullable().optional(),
    allUnmapped: z.boolean().optional(),
  })
  .strict();

const importRowSchema = z
  .object({
    shop: z.string().max(120).nullable().optional(),
    sku: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(1000),
    category: z.string().trim().min(1).max(100),
    phoneBrands: z.string().max(240).nullable().optional(),
    partBrand: z.string().max(160).nullable().optional(),
    stockQty: z.number().int().min(0),
    lowStockThreshold: z.number().int().min(0),
    safeStockThreshold: z.number().int().min(0),
    costPrice: z.number().int().min(0),
    sellPrice: z.number().int().min(0),
  })
  .strict();

const importPreviewJsonSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().max(160).optional(),
    fileBase64: z.string().min(1).optional(),
    csvText: z.string().min(1).optional(),
  })
  .strict()
  .refine((value) => Boolean(value.fileBase64 || value.csvText), "Pilih file CSV atau Excel terlebih dulu.");

const importCommitSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    mode: z.enum(["skip", "update"]),
    rows: z.array(importRowSchema).max(2000),
  })
  .strict();

type ImportRow = z.infer<typeof importRowSchema>;
type PartRow = {
  id: string;
  shop: string | null;
  sku: string;
  name: string;
  category: string;
  phone_brands: string | null;
  part_brand: string | null;
  supplier_code: string | null;
  cost_price: number;
  sell_price: number;
  margin: number;
  stock_qty: number;
  low_stock_threshold: number;
  safe_stock_threshold: number;
  stock_status: string;
  shelf_location: string | null;
};

export function statusFor(stock: number, low: number, safe: number) {
  return stock <= 0 ? "habis" : stock <= low || stock < safe ? "menipis" : "aman";
}

function supplierCode(name: string) {
  return name.match(/\/(\d+)\s*$/)?.[1] ?? "";
}

function toPart(row: PartRow) {
  return {
    id: row.id,
    shop: row.shop ?? "",
    sku: row.sku,
    name: row.name,
    category: row.category,
    phoneBrands: row.phone_brands ?? "",
    partBrand: row.part_brand ?? "",
    supplierCode: row.supplier_code ?? "",
    costPrice: row.cost_price,
    sellPrice: row.sell_price,
    sellPriceMissing: row.sell_price === 0,
    margin: row.sell_price - row.cost_price,
    stockQty: row.stock_qty,
    lowStockThreshold: row.low_stock_threshold,
    safeStockThreshold: row.safe_stock_threshold,
    stockStatus: row.stock_status,
    shelfLocation: row.shelf_location,
  };
}

function delimit(text: string) {
  const first = text.replace(/^\uFEFF/, "").split(/\r?\n/, 1)[0] ?? "";
  const tabs = first.match(/\t/g)?.length ?? 0;
  const semicolons = first.match(/;/g)?.length ?? 0;
  const commas = first.match(/,/g)?.length ?? 0;
  if (tabs > semicolons && tabs > commas) return "\t";
  return semicolons > commas ? ";" : ",";
}

function parseCsv(text: string): Record<string, unknown>[] {
  const delimiter = delimit(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && input[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  const headers = (rows.shift() ?? []).map((value) => value.trim());
  return rows.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function headerKey(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function field(row: Record<string, unknown>, names: string[]) {
  const wanted = new Set(names.map(headerKey));
  const pair = Object.entries(row).find(([key]) => wanted.has(headerKey(key)));
  return pair?.[1] ?? "";
}

function numberValue(value: unknown, fallback = 0) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
  const digits = String(value ?? "").replace(/[^\d-]/g, "");
  if (!digits) return fallback;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseImportRow(row: Record<string, unknown>, defaultShop: string): ImportRow {
  const name = String(field(row, ["Nama", "Nama Barang", "Sparepart"])).trim();
  return {
    shop: String(field(row, ["Toko", "Cabang"]) || defaultShop).trim(),
    sku: String(field(row, ["SKU", "Kode SKU", "Kode Barang"])).trim(),
    name,
    category: String(field(row, ["Kategori", "Category"]) || "Lain").trim(),
    phoneBrands: String(field(row, ["Merek HP", "Merek", "Kompatibel"])).trim(),
    partBrand: String(field(row, ["Merek Part", "Brand Part", "Kualitas"])).trim(),
    stockQty: numberValue(field(row, ["Stok", "Stock"]), 0),
    lowStockThreshold: numberValue(field(row, ["Menipis", "Menipis ≤", "Stok Minimum"]), 1),
    safeStockThreshold: numberValue(field(row, ["Aman", "Aman ≥", "Stok Aman"]), 2),
    costPrice: numberValue(field(row, ["Modal", "Harga Modal", "Cost"]), 0),
    sellPrice: numberValue(field(row, ["Jual", "Harga Jual", "Sell"]), 0),
  };
}

async function existingSkus(db: D1Database, shopId: string, skus: string[]) {
  const found = new Map<string, { id: string; sku: string; stockQty: number }>();
  const upperSkus = [...new Set(skus.map((sku) => sku.trim().toUpperCase()).filter(Boolean))];
  // D1 caps bound parameters at 100 per query; chunk at 80 SKUs plus shopId.
  for (let offset = 0; offset < upperSkus.length; offset += 80) {
    const chunk = upperSkus.slice(offset, offset + 80);
    if (!chunk.length) continue;
    const rows = await db
      .prepare(
        `SELECT id,sku,stock_qty FROM spareparts WHERE shop_id=?1 AND UPPER(sku) IN (${chunk.map((_, index) => `?${index + 2}`).join(",")})`,
      )
      .bind(shopId, ...chunk)
      .all<{ id: string; sku: string; stock_qty: number }>();
    rows.results.forEach((row) => found.set(row.sku.toUpperCase(), { id: row.id, sku: row.sku, stockQty: row.stock_qty }));
  }
  return found;
}

function decodeBase64File(raw: string): Uint8Array {
  const cleaned = raw.replace(/^data:[^;]+;base64,/i, "").replace(/\s+/g, "");
  if (cleaned.length > 7_000_000) fail(413, "FILE_TOO_LARGE", "Ukuran file impor maksimal 5 MB.");
  let binary: string;
  try {
    binary = atob(cleaned);
  } catch {
    fail(422, "INVALID_BASE64", "Isi file impor tidak valid. Pilih ulang file lalu coba lagi.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (bytes.byteLength > 5 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran file impor maksimal 5 MB.");
  return bytes;
}

const MAX_IMPORT_ROWS = 2500;

function spreadsheetBytesToRows(fileName: string, bytes: Uint8Array) {
  let rows: Record<string, unknown>[];
  if (/\.(xlsx|xls)$/i.test(fileName)) {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(bytes);
    } catch {
      fail(422, "INVALID_SPREADSHEET", "File Excel tidak bisa dibaca. Simpan ulang sebagai .xlsx atau .csv.");
    }
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) fail(422, "EMPTY_WORKBOOK", "Spreadsheet tidak memiliki sheet pertama.");
    rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  } else {
    rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    fail(422, "TOO_MANY_ROWS", `Maksimal ${MAX_IMPORT_ROWS} baris per file impor. Bagi file menjadi beberapa bagian.`);
  }
  return rows;
}

async function defaultShopName(db: D1Database, shopId: string, fallbackName: string) {
  const row = await db.prepare("SELECT shop_name FROM app_settings WHERE id=?1").bind(shopId).first<{ shop_name: string }>();
  return row?.shop_name ?? fallbackName;
}

export const inventoryRoutes = new Hono<AppEnv>();
inventoryRoutes.use("*", requireAuth);

inventoryRoutes.get("/spareparts", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const query = (url.searchParams.get("q") ?? "").trim();
  const category = url.searchParams.get("category") ?? "";
  const brand = url.searchParams.get("brand") ?? "";
  const status = url.searchParams.get("status") ?? "";
  const modelId = url.searchParams.get("modelId") ?? "";
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 100));
  const offset = Math.min(1_000_000, Math.max(0, Number(url.searchParams.get("offset")) || 0));
  const clauses = ["shop_id=?1", "is_active=1"];
  const args: (string | number)[] = [shopId];
  const add = (sql: string, value: string | number) => {
    args.push(value);
    clauses.push(sql.replace("?", `?${args.length}`));
  };
  if (query) {
    args.push(`%${query}%`);
    const placeholder = `?${args.length}`;
    clauses.push(
      `(name LIKE ${placeholder} OR sku LIKE ${placeholder} OR category LIKE ${placeholder} OR phone_brands LIKE ${placeholder} OR part_brand LIKE ${placeholder} OR supplier_code LIKE ${placeholder})`,
    );
  }
  if (category && category !== "Semua kategori") add("category=?", category);
  if (brand && brand !== "Semua merek") add("phone_brands LIKE ?", `%${brand}%`);
  if (["aman", "menipis", "habis"].includes(status)) add("stock_status=?", status);
  if (modelId) {
    add("EXISTS (SELECT 1 FROM sparepart_compatibility sc WHERE sc.sparepart_id=spareparts.id AND sc.phone_model_id=?)", modelId);
  }
  const where = clauses.join(" AND ");
  const count = await c.env.DB.prepare(`SELECT COUNT(*) AS total FROM spareparts WHERE ${where}`)
    .bind(...args)
    .first<{ total: number }>();
  const rows = await c.env.DB.prepare(
    `SELECT * FROM spareparts WHERE ${where} ORDER BY CASE WHEN stock_qty > 0 THEN 0 ELSE 1 END, category, name LIMIT ?${args.length + 1} OFFSET ?${args.length + 2}`,
  )
    .bind(...args, limit, offset)
    .all<PartRow>();
  return c.json({
    data: rows.results.map(toPart),
    meta: { limit, offset, total: count?.total ?? 0, hasMore: offset + rows.results.length < (count?.total ?? 0) },
  });
});

inventoryRoutes.get("/spareparts/import/batches", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const rows = await c.env.DB.prepare(
    "SELECT b.*, u.name AS imported_by FROM sparepart_import_batches b JOIN users u ON u.id=b.user_id WHERE b.shop_id=?1 ORDER BY b.created_at DESC LIMIT 30",
  )
    .bind(shopId)
    .all();
  return c.json({ data: rows.results });
});

inventoryRoutes.get("/spareparts/import/preview", (c) =>
  c.json({ error: { code: "METHOD_NOT_ALLOWED", message: "Gunakan POST untuk mengirim file impor." } }, 405),
);

inventoryRoutes.post("/spareparts/import/preview", requireTrustedOrigin, async (c) => {
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const contentType = c.req.header("content-type") ?? "";

  let fileName = "stok.csv";
  let bytes: Uint8Array;
  if (contentType.includes("application/json")) {
    const input = await parseJson(c, importPreviewJsonSchema);
    fileName = input.fileName;
    if (input.fileBase64) {
      bytes = decodeBase64File(input.fileBase64);
    } else {
      bytes = new TextEncoder().encode(input.csvText ?? "");
      if (bytes.byteLength > 5 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran file impor maksimal 5 MB.");
    }
  } else {
    const form = await c.req.raw.formData();
    const file = form.get("file");
    if (!(file instanceof File)) fail(422, "FILE_REQUIRED", "Pilih file CSV atau Excel terlebih dulu.");
    if (file.size > 5 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran file impor maksimal 5 MB.");
    fileName = file.name;
    bytes = new Uint8Array(await file.arrayBuffer());
  }

  const parsed = spreadsheetBytesToRows(fileName, bytes);
  const shop = await defaultShopName(c.env.DB, shopId, user.name);
  const rows = parsed.map((row) => parseImportRow(row, shop));
  const existing = await existingSkus(
    c.env.DB,
    shopId,
    rows.map((row) => row.sku),
  );
  const seen = new Set<string>();
  const preview = rows.map((row, index) => {
    const parsedRow = importRowSchema.safeParse(row);
    const errors = parsedRow.success
      ? []
      : parsedRow.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    const key = row.sku.toUpperCase();
    if (key && seen.has(key)) errors.push("SKU duplikat di dalam file.");
    if (key) seen.add(key);
    return {
      rowNumber: index + 2,
      ...row,
      sellPriceMissing: row.sellPrice === 0,
      stockStatus: statusFor(row.stockQty, row.lowStockThreshold, row.safeStockThreshold),
      margin: row.sellPrice - row.costPrice,
      exists: existing.has(key),
      errors,
    };
  });
  return c.json({
    data: {
      fileName,
      totalRows: rows.length,
      newCount: preview.filter((row) => !row.exists && !row.errors.length).length,
      existingCount: preview.filter((row) => row.exists && !row.errors.length).length,
      invalidCount: preview.filter((row) => row.errors.length).length,
      missingPriceCount: preview.filter((row) => !row.errors.length && row.sellPrice === 0).length,
      rows: preview,
    },
  });
});

inventoryRoutes.post("/spareparts/import/commit", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, importCommitSchema);
  const timestamp = now();
  const batchId = id();
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const existing = await existingSkus(
    c.env.DB,
    shopId,
    input.rows.map((row) => row.sku),
  );
  const uniqueSkus = new Set<string>();
  for (const row of input.rows) {
    const key = row.sku.toUpperCase();
    if (uniqueSkus.has(key)) fail(422, "DUPLICATE_SKU", `SKU ${row.sku} muncul lebih dari sekali di impor.`);
    uniqueSkus.add(key);
  }
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const statements: D1PreparedStatement[] = [];
  for (const row of input.rows) {
    const existingEntry = existing.get(row.sku.toUpperCase());
    const already = existingEntry !== undefined;
    if (already && input.mode === "skip") {
      skipped++;
      continue;
    }
    const status = statusFor(row.stockQty, row.lowStockThreshold, row.safeStockThreshold);
    if (already && existingEntry) {
      updated++;
      statements.push(
        c.env.DB.prepare(
          "UPDATE spareparts SET shop=?1,name=?2,category=?3,phone_brands=?4,part_brand=?5,supplier_code=?6,cost_price=?7,sell_price=?8,margin=?9,stock_qty=?10,low_stock_threshold=?11,safe_stock_threshold=?12,stock_status=?13,is_active=1,updated_at=?14 WHERE id=?15 AND shop_id=?16",
        ).bind(
          row.shop ?? null,
          row.name,
          row.category,
          row.phoneBrands ?? null,
          row.partBrand ?? null,
          supplierCode(row.name),
          row.costPrice,
          row.sellPrice,
          row.sellPrice - row.costPrice,
          row.stockQty,
          row.lowStockThreshold,
          row.safeStockThreshold,
          status,
          timestamp,
          existingEntry.id,
          shopId,
        ),
      );
      if (existingEntry.stockQty !== row.stockQty) {
        statements.push(
          c.env.DB.prepare(
            "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,reason,reference_type,reference_id,user_id,created_at) VALUES (?1,?2,?3,'adjust',?4,?5,?6,'adjustment',?7,?8,?9)",
          ).bind(
            id(),
            shopId,
            existingEntry.id,
            Math.abs(row.stockQty - existingEntry.stockQty),
            row.costPrice,
            `Penyesuaian impor ${existingEntry.stockQty} ke ${row.stockQty}`,
            batchId,
            user.id,
            timestamp,
          ),
        );
      }
    } else {
      created++;
      const partId = id();
      statements.push(
        c.env.DB.prepare(
          "INSERT INTO spareparts (id,shop_id,shop,sku,name,category,phone_brands,part_brand,supplier_code,cost_price,sell_price,margin,stock_qty,low_stock_threshold,safe_stock_threshold,stock_status,is_active,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,1,?17,?17)",
        ).bind(
          partId,
          shopId,
          row.shop ?? null,
          row.sku,
          row.name,
          row.category,
          row.phoneBrands ?? null,
          row.partBrand ?? null,
          supplierCode(row.name),
          row.costPrice,
          row.sellPrice,
          row.sellPrice - row.costPrice,
          row.stockQty,
          row.lowStockThreshold,
          row.safeStockThreshold,
          status,
          timestamp,
        ),
      );
      if (row.stockQty > 0) {
        statements.push(
          c.env.DB.prepare(
            "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,reason,reference_type,reference_id,user_id,created_at) VALUES (?1,?2,?3,'in',?4,?5,'Stok awal impor','manual',?6,?7,?8)",
          ).bind(id(), shopId, partId, row.stockQty, row.costPrice, batchId, user.id, timestamp),
        );
      }
    }
  }
  for (let index = 0; index < statements.length; index += 80) {
    await c.env.DB.batch(statements.slice(index, index + 80));
  }
  await c.env.DB.prepare(
    "INSERT INTO sparepart_import_batches (id,shop_id,file_name,total_rows,created_count,updated_count,skipped_count,error_summary,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,?8,?9)",
  )
    .bind(batchId, shopId, input.fileName, input.rows.length, created, updated, skipped, user.id, timestamp)
    .run();
  return c.json(
    { data: { batchId, totalRows: input.rows.length, createdCount: created, updatedCount: updated, skippedCount: skipped } },
    201,
  );
});

inventoryRoutes.post("/spareparts/extract-compatibility", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, extractCompatibilitySchema);
  const catalogRows = await c.env.DB.prepare(
    "SELECT m.id, m.brand, m.model_name, GROUP_CONCAT(c.code) AS codes FROM phone_models m LEFT JOIN phone_model_codes c ON c.phone_model_id=m.id GROUP BY m.id",
  ).all<{ id: string; brand: string; model_name: string; codes: string | null }>();
  const catalogModels = catalogRows.results.map((row) => ({
    id: row.id,
    brand: row.brand,
    modelName: row.model_name,
    codes: row.codes ? row.codes.split(",").filter(Boolean) : [],
  }));

  if (input.name && !input.sparepartIds?.length && !input.allUnmapped) {
    const proposals = extractCompatibilityFromName(input.name, catalogModels, input.phoneBrands);
    return c.json({
      data: [
        {
          sparepartId: null,
          name: input.name,
          models: proposals.map((item) => ({ ...item, alreadyLinked: false })),
        },
      ],
    });
  }

  const shopId = shopIdOf(c.get("user"));
  let parts: { id: string; sku: string; name: string; phone_brands: string | null }[] = [];
  if (input.sparepartIds?.length) {
    for (let offset = 0; offset < input.sparepartIds.length; offset += 80) {
      const chunk = input.sparepartIds.slice(offset, offset + 80);
      const placeholders = chunk.map((_, index) => `?${index + 2}`).join(",");
      const rows = await c.env.DB.prepare(
        `SELECT id,sku,name,phone_brands FROM spareparts WHERE shop_id=?1 AND is_active=1 AND id IN (${placeholders})`,
      )
        .bind(shopId, ...chunk)
        .all<{ id: string; sku: string; name: string; phone_brands: string | null }>();
      parts.push(...rows.results);
    }
  } else {
    const sql = input.allUnmapped
      ? "SELECT id,sku,name,phone_brands FROM spareparts WHERE shop_id=?1 AND is_active=1 AND NOT EXISTS (SELECT 1 FROM sparepart_compatibility sc WHERE sc.sparepart_id=spareparts.id) ORDER BY name LIMIT 200"
      : "SELECT id,sku,name,phone_brands FROM spareparts WHERE shop_id=?1 AND is_active=1 ORDER BY name LIMIT 200";
    const rows = await c.env.DB.prepare(sql)
      .bind(shopId)
      .all<{ id: string; sku: string; name: string; phone_brands: string | null }>();
    parts = rows.results;
  }

  const existingLinks = await c.env.DB.prepare(
    "SELECT sc.sparepart_id, sc.phone_model_id FROM sparepart_compatibility sc JOIN spareparts p ON p.id=sc.sparepart_id WHERE p.shop_id=?1",
  )
    .bind(shopId)
    .all<{
      sparepart_id: string;
      phone_model_id: string;
    }>();
  const linkedByPart = new Map<string, Set<string>>();
  for (const link of existingLinks.results) {
    let set = linkedByPart.get(link.sparepart_id);
    if (!set) {
      set = new Set();
      linkedByPart.set(link.sparepart_id, set);
    }
    set.add(link.phone_model_id);
  }

  const results = parts.map((part) => {
    const linked = linkedByPart.get(part.id) ?? new Set<string>();
    const proposals = extractCompatibilityFromName(part.name, catalogModels, part.phone_brands).map((proposal) => ({
      ...proposal,
      id: proposal.modelId,
      model_name: proposal.modelName,
      alreadyLinked: linked.has(proposal.modelId),
    }));
    return { sparepartId: part.id, sku: part.sku, name: part.name, models: proposals };
  });

  return c.json({ data: results });
});

inventoryRoutes.post("/spareparts/compatibility/batch", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, batchCompatibilitySchema);
  const shopId = shopIdOf(c.get("user"));
  const requestedIds = [...new Set(input.entries.map((entry) => entry.sparepartId))];
  const ownedIds = new Set<string>();
  for (let offset = 0; offset < requestedIds.length; offset += 80) {
    const chunk = requestedIds.slice(offset, offset + 80);
    const ownedRes = await c.env.DB.prepare(
      `SELECT id FROM spareparts WHERE shop_id=?1 AND is_active=1 AND id IN (${chunk.map((_, i) => `?${i + 2}`).join(",")})`,
    )
      .bind(shopId, ...chunk)
      .all<{ id: string }>();
    for (const row of ownedRes.results) ownedIds.add(row.id);
  }
  if (ownedIds.size !== requestedIds.length) {
    fail(404, "NOT_FOUND", "Sebagian sparepart tidak ditemukan di toko ini.");
  }
  const timestamp = now();
  const statements: D1PreparedStatement[] = [];
  let linksAdded = 0;
  for (const entry of input.entries) {
    for (const modelId of entry.modelIds) {
      linksAdded++;
      statements.push(
        c.env.DB.prepare(
          "INSERT OR IGNORE INTO sparepart_compatibility (id,sparepart_id,phone_model_id,note,created_at) VALUES (?1,?2,?3,?4,?5)",
        ).bind(id(), entry.sparepartId, modelId, entry.note ?? "Cocok otomatis dari nama barang", timestamp),
      );
    }
  }
  for (let index = 0; index < statements.length; index += 80) {
    await c.env.DB.batch(statements.slice(index, index + 80));
  }
  return c.json({ data: { processedParts: input.entries.length, linksAttempted: linksAdded } });
});

inventoryRoutes.get("/spareparts/:id/movements", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const type = url.searchParams.get("type") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 100));
  const clauses = ["m.sparepart_id=?1", "m.shop_id=?2"];
  const args: (string | number)[] = [c.req.param("id"), shopId];
  if (["in", "out", "adjust", "return"].includes(type)) {
    args.push(type);
    clauses.push(`m.movement_type=?${args.length}`);
  }
  if (from) {
    args.push(from);
    clauses.push(`m.created_at>=?${args.length}`);
  }
  if (to) {
    args.push(to);
    clauses.push(`m.created_at<=?${args.length}`);
  }
  const rows = await c.env.DB.prepare(
    `SELECT m.*,u.name AS recorded_by FROM stock_movements m JOIN users u ON u.id=m.user_id WHERE ${clauses.join(" AND ")} ORDER BY m.created_at DESC LIMIT ?${args.length + 1}`,
  )
    .bind(...args, limit)
    .all();
  return c.json({ data: rows.results });
});

inventoryRoutes.get("/stock/movements", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const sparepartId = url.searchParams.get("sparepartId") ?? "";
  const type = url.searchParams.get("type") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 100));
  const offset = Math.min(1_000_000, Math.max(0, Number(url.searchParams.get("offset")) || 0));
  const clauses = ["m.shop_id=?1", "p.shop_id=?1"];
  const args: (string | number)[] = [shopId];
  if (sparepartId) {
    args.push(sparepartId);
    clauses.push(`m.sparepart_id=?${args.length}`);
  }
  if (["in", "out", "adjust", "return"].includes(type)) {
    args.push(type);
    clauses.push(`m.movement_type=?${args.length}`);
  }
  if (from) {
    args.push(from);
    clauses.push(`m.created_at>=?${args.length}`);
  }
  if (to) {
    args.push(to);
    clauses.push(`m.created_at<=?${args.length}`);
  }
  const rows = await c.env.DB.prepare(
    `SELECT m.*,p.sku,p.name AS sparepart_name,u.name AS recorded_by FROM stock_movements m JOIN spareparts p ON p.id=m.sparepart_id JOIN users u ON u.id=m.user_id WHERE ${clauses.join(" AND ")} ORDER BY m.created_at DESC LIMIT ?${args.length + 1} OFFSET ?${args.length + 2}`,
  )
    .bind(...args, limit, offset)
    .all();
  return c.json({ data: rows.results, meta: { limit, offset } });
});

inventoryRoutes.post("/spareparts/:id/compatibility", requireTrustedOrigin, async (c) => {
  const partId = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const input = await parseJson(c, compatibilitySchema);
  const current = await c.env.DB.prepare("SELECT id FROM spareparts WHERE id=?1 AND shop_id=?2 AND is_active=1")
    .bind(partId, shopId)
    .first();
  if (!current) fail(404, "NOT_FOUND", "Sparepart tidak ditemukan.");
  const timestamp = now();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare("DELETE FROM sparepart_compatibility WHERE sparepart_id=?1").bind(partId),
  ];
  for (const modelId of input.modelIds) {
    statements.push(
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO sparepart_compatibility (id,sparepart_id,phone_model_id,note,created_at) VALUES (?1,?2,?3,?4,?5)",
      ).bind(id(), partId, modelId, input.note ?? null, timestamp),
    );
  }
  await c.env.DB.batch(statements);
  return c.json({ data: { sparepartId: partId, modelIds: input.modelIds } });
});

inventoryRoutes.get("/spareparts/:id", async (c) => {
  const partId = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const row = await c.env.DB.prepare("SELECT * FROM spareparts WHERE id=?1 AND shop_id=?2 AND is_active=1")
    .bind(partId, shopId)
    .first<PartRow>();
  if (!row) fail(404, "NOT_FOUND", "Sparepart tidak ditemukan.");
  const compat = await c.env.DB.prepare(
    "SELECT m.id,m.brand,m.model_name,sc.note,GROUP_CONCAT(pc.code) AS codes FROM sparepart_compatibility sc JOIN phone_models m ON m.id=sc.phone_model_id LEFT JOIN phone_model_codes pc ON pc.phone_model_id=m.id WHERE sc.sparepart_id=?1 GROUP BY m.id ORDER BY m.brand,m.model_name",
  )
    .bind(partId)
    .all<{ id: string; brand: string; model_name: string; note: string | null; codes: string | null }>();
  return c.json({
    data: {
      ...toPart(row),
      compatibleModels: compat.results.map((item) => ({
        id: item.id,
        brand: item.brand,
        modelName: item.model_name,
        note: item.note,
        codes: item.codes ? item.codes.split(",").filter(Boolean) : [],
      })),
    },
  });
});

inventoryRoutes.post("/spareparts", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, partSchema);
  const timestamp = now();
  const partId = id();
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const shop = input.shop ?? (await defaultShopName(c.env.DB, shopId, user.name));
  const status = statusFor(input.stockQty, input.lowStockThreshold, input.safeStockThreshold);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO spareparts (id,shop_id,shop,sku,name,category,phone_brands,part_brand,supplier_code,cost_price,sell_price,margin,stock_qty,low_stock_threshold,safe_stock_threshold,stock_status,shelf_location,is_active,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,1,?18,?18)",
      ).bind(
        partId,
        shopId,
        shop,
        input.sku,
        input.name,
        input.category,
        input.phoneBrands ?? null,
        input.partBrand ?? null,
        supplierCode(input.name),
        input.costPrice,
        input.sellPrice,
        input.sellPrice - input.costPrice,
        input.stockQty,
        input.lowStockThreshold,
        input.safeStockThreshold,
        status,
        input.shelfLocation ?? null,
        timestamp,
      ),
      ...(input.stockQty > 0
        ? [
            c.env.DB.prepare(
              "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,reason,reference_type,user_id,created_at) VALUES (?1,?2,?3,'in',?4,?5,'Stok awal','manual',?6,?7)",
            ).bind(id(), shopId, partId, input.stockQty, input.costPrice, user.id, timestamp),
          ]
        : []),
    ]);
  } catch {
    fail(409, "SKU_IN_USE", "SKU sudah digunakan atau data tidak dapat disimpan.");
  }
  return c.json(
    {
      data: {
        id: partId,
        ...input,
        shop,
        supplierCode: supplierCode(input.name),
        sellPriceMissing: input.sellPrice === 0,
        margin: input.sellPrice - input.costPrice,
        stockStatus: status,
      },
    },
    201,
  );
});

inventoryRoutes.patch("/spareparts/:id", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, patchPartSchema);
  const partId = c.req.param("id");
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const current = await c.env.DB.prepare("SELECT * FROM spareparts WHERE id=?1 AND shop_id=?2 AND is_active=1")
    .bind(partId, shopId)
    .first<PartRow>();
  if (!current) fail(404, "NOT_FOUND", "Sparepart tidak ditemukan.");
  const merged = {
    shop: input.shop !== undefined ? input.shop : current.shop,
    sku: input.sku ?? current.sku,
    name: input.name ?? current.name,
    category: input.category ?? current.category,
    phoneBrands: input.phoneBrands !== undefined ? input.phoneBrands : current.phone_brands,
    partBrand: input.partBrand !== undefined ? input.partBrand : current.part_brand,
    costPrice: input.costPrice ?? current.cost_price,
    sellPrice: input.sellPrice ?? current.sell_price,
    stockQty: input.stockQty ?? current.stock_qty,
    low: input.lowStockThreshold ?? current.low_stock_threshold,
    safe: input.safeStockThreshold ?? current.safe_stock_threshold,
    shelf: input.shelfLocation !== undefined ? input.shelfLocation : current.shelf_location,
  };
  const timestamp = now();
  const nextStatus = statusFor(merged.stockQty, merged.low, merged.safe);
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "UPDATE spareparts SET shop=?1,sku=?2,name=?3,category=?4,phone_brands=?5,part_brand=?6,supplier_code=?7,cost_price=?8,sell_price=?9,margin=?10,stock_qty=?11,low_stock_threshold=?12,safe_stock_threshold=?13,stock_status=?14,shelf_location=?15,updated_at=?16 WHERE id=?17 AND shop_id=?18",
    ).bind(
      merged.shop,
      merged.sku,
      merged.name,
      merged.category,
      merged.phoneBrands,
      merged.partBrand,
      supplierCode(merged.name),
      merged.costPrice,
      merged.sellPrice,
      merged.sellPrice - merged.costPrice,
      merged.stockQty,
      merged.low,
      merged.safe,
      nextStatus,
      merged.shelf,
      timestamp,
      partId,
      shopId,
    ),
  ];
  if (merged.stockQty !== current.stock_qty) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,reason,reference_type,user_id,created_at) VALUES (?1,?2,?3,'adjust',?4,?5,?6,'adjustment',?7,?8)",
      ).bind(
        id(),
        shopId,
        partId,
        Math.abs(merged.stockQty - current.stock_qty),
        merged.costPrice,
        `Penyesuaian stok manual ${current.stock_qty} ke ${merged.stockQty}`,
        user.id,
        timestamp,
      ),
    );
  }
  try {
    await c.env.DB.batch(statements);
  } catch {
    fail(409, "SKU_IN_USE", "SKU sudah digunakan sparepart lain.");
  }
  return c.json({
    data: {
      id: partId,
      shop: merged.shop ?? "",
      sku: merged.sku,
      name: merged.name,
      category: merged.category,
      phoneBrands: merged.phoneBrands ?? "",
      partBrand: merged.partBrand ?? "",
      supplierCode: supplierCode(merged.name),
      costPrice: merged.costPrice,
      sellPrice: merged.sellPrice,
      sellPriceMissing: merged.sellPrice === 0,
      margin: merged.sellPrice - merged.costPrice,
      stockQty: merged.stockQty,
      lowStockThreshold: merged.low,
      safeStockThreshold: merged.safe,
      stockStatus: nextStatus,
      shelfLocation: merged.shelf,
    },
  });
});

inventoryRoutes.delete("/spareparts/:id", requireTrustedOrigin, async (c) => {
  const partId = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const result = await c.env.DB.prepare(
    "UPDATE spareparts SET is_active=0,updated_at=?1 WHERE id=?2 AND shop_id=?3 AND is_active=1",
  )
    .bind(now(), partId, shopId)
    .run();
  if (!result.meta.changes) fail(404, "NOT_FOUND", "Sparepart tidak ditemukan.");
  return c.json({ data: { id: partId, archived: true } });
});

inventoryRoutes.post("/stock/movements", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, movementSchema);
  if (input.movementType !== "adjust" && input.qty < 1) {
    fail(422, "INVALID_QTY", "Jumlah barang minimal 1.");
  }
  const user = c.get("user");
  const userId = user.id;
  const shopId = shopIdOf(user);
  const timestamp = now();
  const movementId = id();
  const part = await c.env.DB.prepare(
    "SELECT id,sku,stock_qty,cost_price,sell_price,low_stock_threshold,safe_stock_threshold FROM spareparts WHERE id=?1 AND shop_id=?2 AND is_active=1",
  )
    .bind(input.sparepartId, shopId)
    .first<{
      id: string;
      sku: string;
      stock_qty: number;
      cost_price: number;
      sell_price: number;
      low_stock_threshold: number;
      safe_stock_threshold: number;
    }>();
  if (!part) fail(404, "NOT_FOUND", "Sparepart tidak ditemukan.");

  const isOut = input.movementType === "out";
  const isAdjust = input.movementType === "adjust";
  const nextStock = isAdjust ? input.qty : isOut ? part.stock_qty - input.qty : part.stock_qty + input.qty;
  if (isAdjust && nextStock === part.stock_qty) {
    fail(422, "NO_STOCK_CHANGE", "Jumlah penyesuaian sama dengan stok saat ini.");
  }
  if (nextStock < 0) {
    fail(409, "INSUFFICIENT_STOCK", `Stok ${part.sku} tersisa ${part.stock_qty} unit.`);
  }

  const movementQty = isAdjust ? Math.abs(nextStock - part.stock_qty) : input.qty;
  const unitCost = input.unitCost ?? part.cost_price;
  const nextCost = input.movementType === "in" && input.updateCostPrice && input.unitCost !== undefined ? input.unitCost : part.cost_price;
  const reasonParts = [
    input.reason || (isAdjust ? `Penyesuaian ${part.stock_qty} ke ${nextStock}` : null),
    input.supplier ? `Pemasok: ${input.supplier}` : null,
  ].filter(Boolean);
  const reason = reasonParts.length ? reasonParts.join(" · ") : null;

  const insertMovement = c.env.DB.prepare(
    "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,reason,reference_type,user_id,note,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
  ).bind(
    movementId,
    shopId,
    part.id,
    input.movementType,
    movementQty,
    unitCost,
    reason,
    isAdjust ? "adjustment" : "manual",
    userId,
    input.note ?? null,
    timestamp,
  );

  // For stock-out, insert movement before updating stock so stock_movement_out_guard checks pre-decrement stock,
  // and UPDATE applies stock_qty - qty directly so spareparts_stock_guard + CHECK(stock_qty >= 0) abort races atomically.
  const updateStock = isOut
    ? c.env.DB.prepare(
        "UPDATE spareparts SET stock_qty=stock_qty-?1,stock_status=CASE WHEN stock_qty-?1<=0 THEN 'habis' WHEN stock_qty-?1<=low_stock_threshold OR stock_qty-?1<safe_stock_threshold THEN 'menipis' ELSE 'aman' END,updated_at=?2 WHERE id=?3 AND shop_id=?4",
      ).bind(input.qty, timestamp, part.id, shopId)
    : isAdjust
      ? c.env.DB.prepare("UPDATE spareparts SET stock_qty=?1,stock_status=?2,updated_at=?3 WHERE id=?4 AND shop_id=?5").bind(
          nextStock,
          statusFor(nextStock, part.low_stock_threshold, part.safe_stock_threshold),
          timestamp,
          part.id,
          shopId,
        )
      : c.env.DB.prepare(
          "UPDATE spareparts SET stock_qty=stock_qty+?1,cost_price=?2,margin=sell_price-?2,stock_status=CASE WHEN stock_qty+?1<=0 THEN 'habis' WHEN stock_qty+?1<=low_stock_threshold OR stock_qty+?1<safe_stock_threshold THEN 'menipis' ELSE 'aman' END,updated_at=?3 WHERE id=?4 AND shop_id=?5",
        ).bind(input.qty, nextCost, timestamp, part.id, shopId);

  try {
    await c.env.DB.batch(isOut ? [insertMovement, updateStock] : [updateStock, insertMovement]);
  } catch {
    fail(409, "INSUFFICIENT_STOCK", `Stok ${part.sku} tidak cukup untuk mutasi ini.`);
  }

  const updatedPart = await c.env.DB.prepare("SELECT stock_qty, stock_status FROM spareparts WHERE id=?1 AND shop_id=?2")
    .bind(part.id, shopId)
    .first<{ stock_qty: number; stock_status: string }>();

  return c.json(
    {
      data: {
        id: movementId,
        sparepartId: part.id,
        movementType: input.movementType,
        qty: movementQty,
        stockQty: updatedPart?.stock_qty ?? nextStock,
        stockStatus: updatedPart?.stock_status ?? statusFor(nextStock, part.low_stock_threshold, part.safe_stock_threshold),
      },
    },
    201,
  );
});
