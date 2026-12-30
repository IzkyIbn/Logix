import { Hono } from "hono";
import { z } from "zod";
import { requireAuth, requireOwner, requireTrustedOrigin } from "../lib/auth";
import { base64ToBytes } from "../lib/crypto";
import { fail, id, now, parseJson, signedFileUrl } from "../lib/http";
import type { AppEnv } from "../types";

const settingsSchema = z
  .object({
    shopName: z.string().trim().min(1).max(120),
    shopAddress: z.string().trim().max(500).nullable().optional(),
    shopPhone: z.string().trim().max(40).nullable().optional(),
    receiptFooter: z.string().trim().max(500).nullable().optional(),
    lowStockReminder: z.boolean(),
  })
  .strict();

const customerSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phoneNumber: z.string().trim().max(40).nullable().optional(),
    note: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

const customerPatchSchema = customerSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Isi minimal satu kolom.");

function extensionFor(mime: string) {
  if (/png/i.test(mime)) return "png";
  if (/webp/i.test(mime)) return "webp";
  return "jpg";
}

export const shopRoutes = new Hono<AppEnv>();
shopRoutes.use("*", requireAuth);

shopRoutes.get("/settings", async (c) => {
  let row = await c.env.DB.prepare("SELECT * FROM app_settings ORDER BY rowid LIMIT 1").first<Record<string, unknown>>();
  if (!row) {
    await c.env.DB.prepare("INSERT INTO app_settings (id,shop_name,updated_at) VALUES ('shop-default','Kyy',?1)")
      .bind(now())
      .run();
    row = await c.env.DB.prepare("SELECT * FROM app_settings WHERE id='shop-default'").first<Record<string, unknown>>();
  }
  return c.json({ data: row });
});

shopRoutes.patch("/settings", requireOwner, requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, settingsSchema);
  const current = await c.env.DB.prepare("SELECT id FROM app_settings ORDER BY rowid LIMIT 1").first<{ id: string }>();
  const rowId = current?.id ?? "shop-default";
  await c.env.DB.prepare(
    "INSERT INTO app_settings (id,shop_name,shop_address,shop_phone,receipt_footer,low_stock_reminder,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT(id) DO UPDATE SET shop_name=excluded.shop_name,shop_address=excluded.shop_address,shop_phone=excluded.shop_phone,receipt_footer=excluded.receipt_footer,low_stock_reminder=excluded.low_stock_reminder,updated_at=excluded.updated_at",
  )
    .bind(
      rowId,
      input.shopName,
      input.shopAddress ?? null,
      input.shopPhone ?? null,
      input.receiptFooter ?? null,
      input.lowStockReminder ? 1 : 0,
      now(),
    )
    .run();
  return c.json({ data: input });
});

shopRoutes.get("/customers", async (c) => {
  const url = new URL(c.req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 50));
  const baseQuery =
    "SELECT c.*, COUNT(t.id) AS visit_count, MAX(t.created_at) AS last_visit_at FROM customers c LEFT JOIN transactions t ON t.customer_id=c.id";
  const rows = q
    ? await c.env.DB.prepare(`${baseQuery} WHERE c.name LIKE ?1 OR c.phone_number LIKE ?1 GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ?2`)
        .bind(`%${q}%`, limit)
        .all()
    : await c.env.DB.prepare(`${baseQuery} GROUP BY c.id ORDER BY c.updated_at DESC LIMIT ?1`).bind(limit).all();
  return c.json({ data: rows.results });
});

shopRoutes.post("/customers", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, customerSchema);
  const timestamp = now();
  if (input.phoneNumber) {
    const prior = await c.env.DB.prepare("SELECT id FROM customers WHERE phone_number=?1 LIMIT 1")
      .bind(input.phoneNumber)
      .first<{ id: string }>();
    if (prior) {
      await c.env.DB.prepare("UPDATE customers SET name=?1,note=?2,updated_at=?3 WHERE id=?4")
        .bind(input.name, input.note ?? null, timestamp, prior.id)
        .run();
      return c.json({ data: { id: prior.id, ...input }, existing: true });
    }
  }
  const customerId = id();
  await c.env.DB.prepare("INSERT INTO customers (id,name,phone_number,note,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?5)")
    .bind(customerId, input.name, input.phoneNumber ?? null, input.note ?? null, timestamp)
    .run();
  return c.json({ data: { id: customerId, ...input } }, 201);
});

shopRoutes.patch("/customers/:id", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, customerPatchSchema);
  const customerId = c.req.param("id");
  const columns: Record<string, string> = { name: "name", phoneNumber: "phone_number", note: "note" };
  const setters: string[] = [];
  const values: (string | null)[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (key in input) {
      setters.push(`${column}=?${values.length + 1}`);
      values.push((input as Record<string, unknown>)[key] as string | null);
    }
  }
  setters.push(`updated_at=?${values.length + 1}`);
  values.push(now());
  values.push(customerId);
  const result = await c.env.DB.prepare(`UPDATE customers SET ${setters.join(",")} WHERE id=?${values.length}`)
    .bind(...values)
    .run();
  if (!result.meta.changes) fail(404, "NOT_FOUND", "Pelanggan tidak ditemukan.");
  return c.json({ data: { id: customerId, ...input } });
});

shopRoutes.get("/customers/:id/transactions", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT t.id,t.invoice_no,t.status,t.total,t.complaint,t.created_at,t.phone_model_id,m.brand AS phone_brand,m.model_name AS phone_model FROM transactions t LEFT JOIN phone_models m ON m.id=t.phone_model_id WHERE t.customer_id=?1 ORDER BY t.created_at DESC LIMIT 100",
  )
    .bind(c.req.param("id"))
    .all();
  return c.json({ data: rows.results });
});

const photoJsonSchema = z
  .object({
    imageBase64: z.string().min(20),
    mimeType: z.string().trim().max(40).optional(),
  })
  .strict();

shopRoutes.post("/profile/photo", requireTrustedOrigin, async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let bytes: Uint8Array;
  let mimeType = "image/jpeg";

  if (contentType.includes("application/json")) {
    const input = await parseJson(c, photoJsonSchema);
    mimeType = input.mimeType && /^image\/(jpeg|png|webp)$/i.test(input.mimeType) ? input.mimeType : "image/jpeg";
    try {
      bytes = base64ToBytes(input.imageBase64);
    } catch {
      fail(422, "INVALID_IMAGE", "Data foto profil tidak valid.");
    }
    if (bytes.byteLength === 0) fail(422, "FILE_REQUIRED", "Pilih foto profil terlebih dulu.");
    if (bytes.byteLength > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto profil maksimal 8 MB.");
  } else {
    const form = await c.req.raw.formData();
    const file = form.get("file");
    if (!(file instanceof File)) fail(422, "FILE_REQUIRED", "Pilih foto profil terlebih dulu.");
    if (file.size > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto profil maksimal 8 MB.");
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) fail(415, "UNSUPPORTED_IMAGE", "Gunakan foto JPG, PNG, atau WebP.");
    mimeType = file.type;
    bytes = new Uint8Array(await file.arrayBuffer());
  }

  const user = c.get("user");
  const key = `profile_${user.id}_${id()}.${extensionFor(mimeType)}`;
  await c.env.PHOTOS.put(key, bytes, {
    httpMetadata: { contentType: mimeType },
    customMetadata: { userId: user.id },
  });
  await c.env.DB.prepare("UPDATE users SET avatar_key=?1,updated_at=?2 WHERE id=?3").bind(key, now(), user.id).run();
  if (user.avatar_key && user.avatar_key !== key) {
    try {
      await c.env.PHOTOS.delete(user.avatar_key);
    } catch {
      // Best-effort cleanup of replaced profile photo.
    }
  }
  return c.json({ data: { avatarKey: key, avatarUrl: await signedFileUrl(key, c.env.JWT_SECRET) } });
});
