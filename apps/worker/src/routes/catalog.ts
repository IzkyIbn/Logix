import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import { POPULAR_PHONE_MODELS } from "../data/popular-models";
import { canAccessFileKey, requireAuth, requireOwner, requireTrustedOrigin, shopIdOf } from "../lib/auth";
import { base64ToBytes, detectImageMime, sha256 } from "../lib/crypto";
import { fail, id, now, parseJson, signedFileUrl } from "../lib/http";
import { MAX_PHOTOS_PER_MODEL, saveSharedModelPhoto } from "../lib/model-photos";
import { deletePhoto, putPhoto } from "../lib/photo-storage";
import type { AppEnv } from "../types";

const codeItemSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    note: z.string().trim().max(120).optional(),
  })
  .strict();

const modelSchema = z
  .object({
    brand: z.string().trim().min(1).max(80),
    modelName: z.string().trim().min(1).max(120),
    releaseYear: z.number().int().min(1990).max(2100).nullable().optional(),
    codes: z.array(codeItemSchema).min(1).max(20),
    cameraCount: z.number().int().min(0).max(10).default(0),
    cameraLayout: z.string().trim().max(60).nullable().optional(),
    cameraShape: z.string().trim().max(60).nullable().optional(),
    cameraPosition: z.string().trim().max(60).nullable().optional(),
    cameraModuleWidthRatio: z.number().min(0).max(1).nullable().optional(),
    flashPosition: z.string().trim().max(60).nullable().optional(),
    hasBackFingerprintSensor: z.boolean().default(false),
    fingerprintPosition: z.string().trim().max(60).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    isPopularId: z.boolean().default(false),
  })
  .strict();

const patchSchema = modelSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Isi minimal satu kolom.");

const serviceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    defaultPrice: z.number().int().min(0),
    estimatedMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  })
  .strict();

const servicePatchSchema = serviceSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Isi minimal satu kolom.");

const photoJsonSchema = z
  .object({
    imageBase64: z.string().min(20),
    mimeType: z.string().trim().max(40).optional(),
    caption: z.string().trim().max(240).optional(),
    isPrimary: z.boolean().optional(),
  })
  .strict();

function extensionFor(mime: string) {
  if (/png/i.test(mime)) return "png";
  if (/webp/i.test(mime)) return "webp";
  return "jpg";
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function readPhoto(c: Context<AppEnv>) {
  const contentType = c.req.header("content-type") ?? "";
  let bytes: Uint8Array;
  let caption = "";
  let isPrimary = false;
  if (contentType.includes("application/json")) {
    const input = await parseJson(c, photoJsonSchema);
    try {
      bytes = base64ToBytes(input.imageBase64);
    } catch {
      fail(422, "INVALID_IMAGE", "Data foto tidak valid. Ambil foto ulang lalu coba lagi.");
    }
    if (bytes.byteLength === 0) fail(422, "FILE_REQUIRED", "Pilih foto terlebih dulu.");
    if (bytes.byteLength > 10 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 10 MB.");
    caption = input.caption ?? "";
    isPrimary = Boolean(input.isPrimary);
  } else {
    const form = await c.req.raw.formData();
    const file = form.get("file");
    if (!(file instanceof File)) fail(422, "FILE_REQUIRED", "Pilih foto terlebih dulu.");
    if (file.size > 10 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 10 MB.");
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) fail(415, "UNSUPPORTED_IMAGE", "Gunakan foto JPG, PNG, atau WebP.");
    bytes = new Uint8Array(await file.arrayBuffer());
    caption = String(form.get("caption") ?? "").trim();
    isPrimary = String(form.get("isPrimary") ?? "").toLowerCase() === "true";
  }
  const detectedMime = detectImageMime(bytes);
  if (!detectedMime) fail(415, "UNSUPPORTED_IMAGE", "Format isi foto tidak valid. Gunakan JPG, PNG, atau WebP asli.");
  return { bytes, mimeType: detectedMime, caption, isPrimary };
}

export async function listCompatibleSpareparts(db: D1Database, modelId: string, shopId: string) {
  const rows = await db
    .prepare(
      "SELECT p.id,p.shop,p.sku,p.name,p.category,p.phone_brands,p.part_brand,p.supplier_code,p.cost_price,p.sell_price,p.margin,p.stock_qty,p.low_stock_threshold,p.safe_stock_threshold,p.stock_status,p.shelf_location,sc.note AS compatibility_note FROM sparepart_compatibility sc JOIN spareparts p ON p.id=sc.sparepart_id WHERE sc.phone_model_id=?1 AND p.shop_id=?2 AND p.is_active=1 ORDER BY CASE WHEN p.stock_qty > 0 THEN 0 ELSE 1 END, p.stock_qty DESC, p.category, p.name",
    )
    .bind(modelId, shopId)
    .all<Record<string, unknown>>();
  return rows.results.map((row) => ({
    id: String(row.id),
    shop: String(row.shop ?? ""),
    sku: String(row.sku),
    name: String(row.name),
    category: String(row.category),
    phoneBrands: String(row.phone_brands ?? ""),
    partBrand: String(row.part_brand ?? ""),
    supplierCode: String(row.supplier_code ?? ""),
    costPrice: Number(row.cost_price ?? 0),
    sellPrice: Number(row.sell_price ?? 0),
    sellPriceMissing: Number(row.sell_price ?? 0) === 0,
    margin: Number(row.sell_price ?? 0) - Number(row.cost_price ?? 0),
    stockQty: Number(row.stock_qty ?? 0),
    lowStockThreshold: Number(row.low_stock_threshold ?? 1),
    safeStockThreshold: Number(row.safe_stock_threshold ?? 2),
    stockStatus: String(row.stock_status ?? "habis"),
    shelfLocation: row.shelf_location ? String(row.shelf_location) : null,
    compatibilityNote: row.compatibility_note ? String(row.compatibility_note) : null,
  }));
}

export const catalogRoutes = new Hono<AppEnv>();
catalogRoutes.use("*", requireAuth);

catalogRoutes.get("/phone-models", async (c) => {
  const url = new URL(c.req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const brand = url.searchParams.get("brand") ?? "";
  const popularOnly = url.searchParams.get("popularOnly") === "1";
  const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit")) || 600));
  const offset = Math.min(1_000_000, Math.max(0, Number(url.searchParams.get("offset")) || 0));
  const clauses = ["1=1"];
  const args: (string | number)[] = [];
  if (q) {
    args.push(`%${q}%`);
    const param = `?${args.length}`;
    clauses.push(
      `(m.brand LIKE ${param} OR m.model_name LIKE ${param} OR EXISTS (SELECT 1 FROM phone_model_codes c WHERE c.phone_model_id=m.id AND c.code LIKE ${param}))`,
    );
  }
  if (brand && brand !== "Semua merek") {
    args.push(brand);
    clauses.push(`m.brand=?${args.length}`);
  }
  if (popularOnly) clauses.push("m.is_popular_id=1");
  const shopId = shopIdOf(c.get("user"));
  const where = clauses.join(" AND ");
  const shopParam = `?${args.length + 1}`;
  const limitParam = `?${args.length + 2}`;
  const offsetParam = `?${args.length + 3}`;
  const [countRow, rows] = await Promise.all([
    c.env.DB.prepare(`SELECT COUNT(*) AS total FROM phone_models m WHERE ${where}`).bind(...args).first<{ total: number }>(),
    c.env.DB.prepare(
      `SELECT m.*, GROUP_CONCAT(DISTINCT c.code) AS model_codes,
        (SELECT COUNT(*) FROM phone_model_photos p WHERE p.phone_model_id=m.id) AS photo_count,
        (SELECT p.image_key FROM phone_model_photos p WHERE p.phone_model_id=m.id ORDER BY p.is_primary DESC, p.created_at DESC LIMIT 1) AS primary_photo_key,
        (SELECT COUNT(*) FROM sparepart_compatibility sc JOIN spareparts sp ON sp.id=sc.sparepart_id WHERE sc.phone_model_id=m.id AND sp.shop_id=${shopParam} AND sp.is_active=1) AS sparepart_count
      FROM phone_models m
      LEFT JOIN phone_model_codes c ON c.phone_model_id=m.id
      WHERE ${where}
      GROUP BY m.id
      ORDER BY m.is_popular_id DESC, m.brand, m.model_name
      LIMIT ${limitParam} OFFSET ${offsetParam}`,
    )
      .bind(...args, shopId, limit, offset)
      .all<Record<string, unknown>>(),
  ]);
  const data = await Promise.all(
    rows.results.map(async (row) => ({
      ...row,
      primary_photo_url: await signedFileUrl(
        typeof row.primary_photo_key === "string" ? row.primary_photo_key : null,
        c.env.JWT_SECRET,
      ),
    })),
  );
  return c.json({
    data,
    meta: {
      limit,
      offset,
      total: countRow?.total ?? 0,
      hasMore: offset + data.length < (countRow?.total ?? 0),
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
    },
  });
});

catalogRoutes.post("/phone-models/refresh-catalog", requireOwner, requireTrustedOrigin, async (c) => {
  const timestamp = now();
  const existingModels = await c.env.DB.prepare("SELECT seed_key, id FROM phone_models WHERE seed_key IS NOT NULL").all<{
    seed_key: string;
    id: string;
  }>();
  const existingCodes = await c.env.DB.prepare("SELECT UPPER(code) AS code FROM phone_model_codes").all<{ code: string }>();
  const modelBySeedKey = new Map(existingModels.results.map((row) => [row.seed_key, row.id]));
  const codeSet = new Set(existingCodes.results.map((row) => row.code));

  const statements: D1PreparedStatement[] = [];
  let addedModels = 0;
  let updatedModels = 0;
  let addedCodes = 0;

  for (const model of POPULAR_PHONE_MODELS) {
    const existingId = modelBySeedKey.get(model.seedKey);
    const modelId = existingId ?? `model-${model.seedKey}`;
    if (!existingId) {
      addedModels++;
      statements.push(
        c.env.DB.prepare(
          "INSERT OR IGNORE INTO phone_models (id,brand,model_name,release_year,is_popular_id,seed_key,camera_count,camera_layout,camera_shape,camera_position,camera_module_width_ratio,flash_position,has_back_fingerprint_sensor,fingerprint_position,notes,created_at,updated_at) VALUES (?1,?2,?3,?4,1,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?15)",
        ).bind(
          modelId,
          model.brand,
          model.modelName,
          model.releaseYear,
          model.seedKey,
          model.cameraCount,
          model.cameraLayout,
          model.cameraShape,
          model.cameraPosition,
          model.cameraModuleWidthRatio,
          model.flashPosition,
          model.hasBackFingerprintSensor ? 1 : 0,
          model.fingerprintPosition,
          model.notes,
          timestamp,
        ),
      );
    } else {
      updatedModels++;
      statements.push(
        c.env.DB.prepare(
          "UPDATE phone_models SET camera_count=?1,camera_layout=?2,camera_shape=?3,camera_position=?4,camera_module_width_ratio=?5,flash_position=?6,fingerprint_position=?7,has_back_fingerprint_sensor=?8,notes=?9,updated_at=?10 WHERE id=?11",
        ).bind(
          model.cameraCount,
          model.cameraLayout,
          model.cameraShape,
          model.cameraPosition,
          model.cameraModuleWidthRatio,
          model.flashPosition,
          model.fingerprintPosition,
          model.hasBackFingerprintSensor ? 1 : 0,
          model.notes,
          timestamp,
          modelId,
        ),
      );
    }

    for (const item of model.codes) {
      const normalized = item.code.toUpperCase().replace(/\s+/g, "");
      if (!codeSet.has(normalized)) {
        addedCodes++;
        codeSet.add(normalized);
        statements.push(
          c.env.DB.prepare(
            "INSERT OR IGNORE INTO phone_model_codes (id,phone_model_id,code,code_note,source,created_at) VALUES (?1,?2,?3,?4,'seed',?5)",
          ).bind(`code-${slug(normalized)}`, modelId, normalized, item.note ?? null, timestamp),
        );
      }
    }
  }

  for (let index = 0; index < statements.length; index += 80) {
    await c.env.DB.batch(statements.slice(index, index + 80));
  }

  return c.json({
    data: {
      totalCatalog: POPULAR_PHONE_MODELS.length,
      addedModels,
      updatedModels,
      addedCodes,
      refreshedAt: timestamp,
    },
  });
});

catalogRoutes.get("/phone-models/:id/spareparts", async (c) => {
  const modelId = c.req.param("id");
  const model = await c.env.DB.prepare("SELECT id FROM phone_models WHERE id=?1").bind(modelId).first();
  if (!model) fail(404, "NOT_FOUND", "Tipe HP tidak ditemukan.");
  const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, modelId, shopIdOf(c.get("user")));
  return c.json({ data: compatibleSpareparts });
});

catalogRoutes.get("/phone-models/:id", async (c) => {
  const modelId = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const model = await c.env.DB.prepare("SELECT * FROM phone_models WHERE id=?1").bind(modelId).first<Record<string, unknown>>();
  if (!model) fail(404, "NOT_FOUND", "Tipe HP tidak ditemukan.");
  const [codes, photos, compatibleSpareparts, confirmations] = await Promise.all([
    c.env.DB.prepare("SELECT id,code,code_note,source FROM phone_model_codes WHERE phone_model_id=?1 ORDER BY code")
      .bind(modelId)
      .all(),
    c.env.DB.prepare(
      "SELECT id,image_key,caption,is_primary,source,created_at FROM phone_model_photos WHERE phone_model_id=?1 ORDER BY is_primary DESC,created_at DESC",
    )
      .bind(modelId)
      .all<Record<string, unknown>>(),
    listCompatibleSpareparts(c.env.DB, modelId, shopId),
    c.env.DB.prepare(
      "SELECT attribute_key,value,confirmed_count,disputed_count,last_confirmed_at FROM catalog_attribute_confirmations WHERE phone_model_id=?1 ORDER BY confirmed_count DESC",
    )
      .bind(modelId)
      .all(),
  ]);
  const signedPhotos = await Promise.all(
    photos.results.map(async (photo) => ({
      ...photo,
      imageUrl: await signedFileUrl(String(photo.image_key), c.env.JWT_SECRET),
    })),
  );
  return c.json({
    data: {
      ...model,
      codes: codes.results,
      photos: signedPhotos,
      photoCount: signedPhotos.length,
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
      remainingPhotoSlots: Math.max(0, MAX_PHOTOS_PER_MODEL - signedPhotos.length),
      compatibleSpareparts,
      confirmedAttributes: confirmations.results,
    },
  });
});

catalogRoutes.post("/phone-models", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, modelSchema);
  const timestamp = now();
  const modelId = id();
  const codes = input.codes.map((item) => item.code.toUpperCase().replace(/\s+/g, ""));
  if (new Set(codes).size !== codes.length) fail(422, "DUPLICATE_CODE", "Kode model tidak boleh berulang.");
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO phone_models (id,brand,model_name,release_year,is_popular_id,camera_count,camera_layout,camera_shape,camera_position,camera_module_width_ratio,flash_position,has_back_fingerprint_sensor,fingerprint_position,notes,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?15)",
    ).bind(
      modelId,
      input.brand,
      input.modelName,
      input.releaseYear ?? null,
      input.isPopularId ? 1 : 0,
      input.cameraCount,
      input.cameraLayout ?? null,
      input.cameraShape ?? null,
      input.cameraPosition ?? null,
      input.cameraModuleWidthRatio ?? null,
      input.flashPosition ?? null,
      input.hasBackFingerprintSensor ? 1 : 0,
      input.fingerprintPosition ?? (input.hasBackFingerprintSensor ? "tengah_atas" : "tidak_ada"),
      input.notes ?? null,
      timestamp,
    ),
  ];
  for (const [index, code] of codes.entries()) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO phone_model_codes (id,phone_model_id,code,code_note,source,created_at) VALUES (?1,?2,?3,?4,'manual',?5)",
      ).bind(id(), modelId, code, input.codes[index].note ?? null, timestamp),
    );
  }
  try {
    await c.env.DB.batch(statements);
  } catch {
    fail(409, "MODEL_CODE_IN_USE", "Kode model sudah terhubung ke tipe HP lain.");
  }
  return c.json({ data: { id: modelId, ...input, codes } }, 201);
});

catalogRoutes.patch("/phone-models/:id", requireOwner, requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, patchSchema);
  const modelId = c.req.param("id");
  const current = await c.env.DB.prepare("SELECT id, seed_key FROM phone_models WHERE id=?1")
    .bind(modelId)
    .first<{ id: string; seed_key: string | null }>();
  if (!current) fail(404, "NOT_FOUND", "Tipe HP tidak ditemukan.");
  const columns: Record<string, string> = {
    brand: "brand",
    modelName: "model_name",
    releaseYear: "release_year",
    isPopularId: "is_popular_id",
    cameraCount: "camera_count",
    cameraLayout: "camera_layout",
    cameraShape: "camera_shape",
    cameraPosition: "camera_position",
    cameraModuleWidthRatio: "camera_module_width_ratio",
    flashPosition: "flash_position",
    hasBackFingerprintSensor: "has_back_fingerprint_sensor",
    fingerprintPosition: "fingerprint_position",
    notes: "notes",
  };
  const setters: string[] = [];
  const values: (string | number | null)[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (key in input) {
      const value = (input as Record<string, unknown>)[key];
      setters.push(`${column}=?${values.length + 1}`);
      values.push(typeof value === "boolean" ? Number(value) : (value as string | number | null));
    }
  }
  const timestamp = now();
  const statements: D1PreparedStatement[] = [];
  if (setters.length > 0) {
    setters.push(`updated_at=?${values.length + 1}`);
    values.push(timestamp);
    values.push(modelId);
    statements.push(c.env.DB.prepare(`UPDATE phone_models SET ${setters.join(",")} WHERE id=?${values.length}`).bind(...values));
  }
  if (input.codes) {
    const normalized = input.codes.map((item) => ({
      code: item.code.toUpperCase().replace(/\s+/g, ""),
      note: item.note ?? null,
    }));
    if (new Set(normalized.map((item) => item.code)).size !== normalized.length) {
      fail(422, "DUPLICATE_CODE", "Kode model tidak boleh berulang.");
    }
    if (current.seed_key) {
      statements.push(
        c.env.DB.prepare("DELETE FROM phone_model_codes WHERE phone_model_id=?1 AND source!='seed'").bind(modelId),
      );
      for (const item of normalized) {
        statements.push(
          c.env.DB.prepare(
            "INSERT OR IGNORE INTO phone_model_codes (id,phone_model_id,code,code_note,source,created_at) VALUES (?1,?2,?3,?4,'manual',?5)",
          ).bind(id(), modelId, item.code, item.note, timestamp),
        );
      }
    } else {
      statements.push(c.env.DB.prepare("DELETE FROM phone_model_codes WHERE phone_model_id=?1").bind(modelId));
      for (const item of normalized) {
        statements.push(
          c.env.DB.prepare(
            "INSERT INTO phone_model_codes (id,phone_model_id,code,code_note,source,created_at) VALUES (?1,?2,?3,?4,'manual',?5)",
          ).bind(id(), modelId, item.code, item.note, timestamp),
        );
      }
    }
  }
  try {
    if (statements.length) await c.env.DB.batch(statements);
  } catch {
    fail(409, "MODEL_CODE_IN_USE", "Salah satu kode model sudah dipakai tipe HP lain.");
  }
  return c.json({ data: { id: modelId, ...input } });
});

catalogRoutes.post("/phone-models/:id/photos", requireTrustedOrigin, async (c) => {
  const modelId = c.req.param("id");
  const model = await c.env.DB.prepare("SELECT id FROM phone_models WHERE id=?1").bind(modelId).first();
  if (!model) fail(404, "NOT_FOUND", "Tipe HP tidak ditemukan.");
  const { bytes, mimeType, caption, isPrimary } = await readPhoto(c);
  const photoHash = await sha256(bytes);
  const key = `model_${modelId}_${id()}.${extensionFor(mimeType)}`;

  const result = await saveSharedModelPhoto(c.env.DB, {
    modelId,
    imageKey: key,
    photoHash,
    caption: caption || "Foto referensi punggung",
    source: "manual",
    isPrimary,
    uploadToR2: async () => {
      await putPhoto(c.env, key, bytes, mimeType, { modelId, sharedCatalog: "1" });
    },
  });

  if (result.limitReached) {
    fail(
      409,
      "PHOTO_LIMIT_REACHED",
      `Batas maksimal ${MAX_PHOTOS_PER_MODEL} foto belakang untuk model HP ini sudah penuh (${result.photoCount}/${MAX_PHOTOS_PER_MODEL}). Hapus salah satu foto lama jika ingin mengganti.`,
      { photoCount: result.photoCount, maxPhotosPerModel: MAX_PHOTOS_PER_MODEL },
    );
  }

  return c.json(
    {
      data: {
        id: result.photoId,
        modelId,
        imageKey: result.imageKey,
        imageUrl: await signedFileUrl(result.imageKey, c.env.JWT_SECRET),
        isPrimary: result.isPrimary,
        deduplicated: result.deduplicated,
        photoCount: result.photoCount,
        maxPhotosPerModel: result.maxPhotosPerModel,
      },
    },
    result.deduplicated ? 200 : 201,
  );
});

catalogRoutes.delete("/phone-models/:id/photos/:photoId", requireOwner, requireTrustedOrigin, async (c) => {
  const modelId = c.req.param("id");
  const photoId = c.req.param("photoId");
  const photo = await c.env.DB.prepare("SELECT id,image_key,is_primary FROM phone_model_photos WHERE id=?1 AND phone_model_id=?2")
    .bind(photoId, modelId)
    .first<{ id: string; image_key: string; is_primary: number }>();
  if (!photo) fail(404, "NOT_FOUND", "Foto referensi tidak ditemukan.");

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE scan_logs SET matched_photo_id=NULL WHERE matched_photo_id=?1").bind(photoId),
    c.env.DB.prepare("DELETE FROM phone_model_photos WHERE id=?1").bind(photoId),
  ]);

  if (Number(photo.is_primary) === 1) {
    const replacement = await c.env.DB.prepare(
      "SELECT id FROM phone_model_photos WHERE phone_model_id=?1 ORDER BY created_at DESC LIMIT 1",
    )
      .bind(modelId)
      .first<{ id: string }>();
    if (replacement) {
      await c.env.DB.prepare("UPDATE phone_model_photos SET is_primary=1 WHERE id=?1").bind(replacement.id).run();
    }
  }

  const remainingRefs = await c.env.DB.prepare(
    "SELECT (SELECT COUNT(*) FROM phone_model_photos WHERE image_key=?1) + (SELECT COUNT(*) FROM scan_logs WHERE image_key=?1) AS ref_count",
  )
    .bind(photo.image_key)
    .first<{ ref_count: number }>();
  if (!remainingRefs?.ref_count) {
    await deletePhoto(c.env, photo.image_key);
  }

  const countRow = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM phone_model_photos WHERE phone_model_id=?1")
    .bind(modelId)
    .first<{ total: number }>();

  return c.json({
    data: {
      id: photoId,
      deleted: true,
      photoCount: Number(countRow?.total ?? 0),
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
    },
  });
});

catalogRoutes.get("/services", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const includeInactive = new URL(c.req.url).searchParams.get("includeInactive") === "1";
  const rows = await c.env.DB.prepare(
    `SELECT id,name,default_price,estimated_minutes,is_active FROM service_catalog WHERE shop_id=?1 ${includeInactive ? "" : "AND is_active=1 "}ORDER BY name`,
  )
    .bind(shopId)
    .all();
  return c.json({ data: rows.results });
});

catalogRoutes.post("/services", requireOwner, requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, serviceSchema);
  const serviceId = id();
  const shopId = shopIdOf(c.get("user"));
  const timestamp = now();
  await c.env.DB.prepare(
    "INSERT INTO service_catalog (id,shop_id,name,default_price,estimated_minutes,is_active,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,1,?6,?6)",
  )
    .bind(serviceId, shopId, input.name, input.defaultPrice, input.estimatedMinutes ?? null, timestamp)
    .run();
  return c.json({ data: { id: serviceId, ...input, isActive: true } }, 201);
});

catalogRoutes.patch("/services/:id", requireOwner, requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, servicePatchSchema);
  const idValue = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const columns: Record<string, string> = {
    name: "name",
    defaultPrice: "default_price",
    estimatedMinutes: "estimated_minutes",
  };
  const setters: string[] = [];
  const values: (string | number | null)[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (key in input) {
      setters.push(`${column}=?${values.length + 1}`);
      values.push((input as Record<string, unknown>)[key] as string | number | null);
    }
  }
  setters.push(`updated_at=?${values.length + 1}`);
  values.push(now());
  values.push(idValue);
  values.push(shopId);
  const result = await c.env.DB.prepare(
    `UPDATE service_catalog SET ${setters.join(",")} WHERE id=?${values.length - 1} AND shop_id=?${values.length} AND is_active=1`,
  )
    .bind(...values)
    .run();
  if (!result.meta.changes) fail(404, "NOT_FOUND", "Jasa tidak ditemukan.");
  return c.json({ data: { id: idValue, ...input } });
});

catalogRoutes.delete("/services/:id", requireOwner, requireTrustedOrigin, async (c) => {
  const idValue = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const result = await c.env.DB.prepare(
    "UPDATE service_catalog SET is_active=0,updated_at=?1 WHERE id=?2 AND shop_id=?3 AND is_active=1",
  )
    .bind(now(), idValue, shopId)
    .run();
  if (!result.meta.changes) fail(404, "NOT_FOUND", "Jasa tidak ditemukan.");
  return c.json({ data: { id: idValue, archived: true } });
});

catalogRoutes.get("/files/:key/signed-url", async (c) => {
  const key = c.req.param("key");
  if (!/^(model_[\w-]+|profile_[\w-]+|scan_[\w-]+)\.(jpg|jpeg|png|webp)$/.test(key)) {
    fail(404, "NOT_FOUND", "Foto tidak ditemukan.");
  }
  const allowed = await canAccessFileKey(c.env.DB, c.get("user"), key);
  if (!allowed) fail(403, "FORBIDDEN", "Anda tidak memiliki akses ke foto ini.");
  const url = await signedFileUrl(key, c.env.JWT_SECRET, 900);
  return c.json({ data: { url, expiresIn: 900 } });
});
