import { Hono } from "hono";
import { z } from "zod";
import { requireAuth, requireTrustedOrigin, shopIdOf } from "../lib/auth";
import { fail, id, now, parseJson } from "../lib/http";
import type { AppEnv } from "../types";

const createSchema = z
  .object({
    clientUuid: z.string().uuid(),
    customerId: z.string().min(1).max(120).optional(),
    customer: z
      .object({
        name: z.string().trim().min(1).max(120),
        phoneNumber: z.string().trim().max(40).optional(),
      })
      .strict()
      .optional(),
    phoneModelId: z.string().min(1).max(120).optional(),
    complaint: z.string().trim().max(2000).optional(),
    deviceIdentifier: z.string().trim().max(80).optional(),
    scanLogId: z.string().min(1).max(120).optional(),
    note: z.string().trim().max(1000).optional(),
    discount: z.number().int().min(0).default(0),
    paymentMethod: z.enum(["cash", "transfer", "qris"]).optional(),
    paidAmount: z.number().int().min(0).default(0),
    items: z
      .array(
        z.discriminatedUnion("itemType", [
          z
            .object({
              itemType: z.literal("sparepart"),
              sparepartId: z.string().min(1).max(120),
              qty: z.number().int().min(1).max(1000),
              unitPrice: z.number().int().min(1).optional(),
            })
            .strict(),
          z
            .object({
              itemType: z.literal("service"),
              serviceCatalogId: z.string().min(1).max(100),
              qty: z.number().int().min(1).max(1000),
              unitPrice: z.number().int().min(0).optional(),
            })
            .strict(),
        ]),
      )
      .min(1)
      .max(100),
  })
  .strict();

const paySchema = z
  .object({
    paymentMethod: z.enum(["cash", "transfer", "qris"]),
    paidAmount: z.number().int().min(0),
  })
  .strict();

const cancelSchema = z.object({ reason: z.string().trim().max(240).optional() }).strict();

type Line = {
  id: string;
  item_type: string;
  sparepart_id: string | null;
  service_catalog_id: string | null;
  item_name: string;
  qty: number;
  unit_price: number;
  unit_cost: number | null;
  line_total: number;
};

async function transactionDetail(db: D1Database, shopId: string, idValue: string) {
  const transaction = await db
    .prepare(
      "SELECT t.*,c.name AS customer_name,c.phone_number AS customer_phone,u.name AS technician_name,m.brand AS phone_brand,m.model_name AS phone_model FROM transactions t LEFT JOIN customers c ON c.id=t.customer_id LEFT JOIN users u ON u.id=t.technician_id LEFT JOIN phone_models m ON m.id=t.phone_model_id WHERE t.shop_id=?1 AND (t.id=?2 OR t.invoice_no=?2)",
    )
    .bind(shopId, idValue)
    .first<Record<string, unknown>>();
  if (!transaction) return null;
  const [items, shop] = await Promise.all([
    db.prepare("SELECT * FROM transaction_items WHERE transaction_id=?1 ORDER BY rowid").bind(transaction.id).all<Line>(),
    db.prepare("SELECT shop_name,shop_address,shop_phone,receipt_footer FROM app_settings WHERE id=?1").bind(shopId).first(),
  ]);
  return { ...transaction, items: items.results, shop };
}

export const transactionRoutes = new Hono<AppEnv>();
transactionRoutes.use("*", requireAuth);

transactionRoutes.get("/transactions", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const status = url.searchParams.get("status") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 50));
  const offset = Math.min(1_000_000, Math.max(0, Number(url.searchParams.get("offset")) || 0));
  const clauses = ["t.shop_id=?1"];
  const args: (string | number)[] = [shopId];
  if (q) {
    args.push(`%${q}%`);
    const p = `?${args.length}`;
    clauses.push(`(t.invoice_no LIKE ${p} OR c.name LIKE ${p} OR c.phone_number LIKE ${p} OR m.model_name LIKE ${p})`);
  }
  if (["paid", "unpaid", "cancelled"].includes(status)) {
    args.push(status);
    clauses.push(`t.status=?${args.length}`);
  }
  if (from) {
    args.push(from);
    clauses.push(`t.created_at>=?${args.length}`);
  }
  if (to) {
    args.push(to);
    clauses.push(`t.created_at<=?${args.length}`);
  }
  const where = clauses.join(" AND ");
  const [countRow, rows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total FROM transactions t LEFT JOIN customers c ON c.id=t.customer_id LEFT JOIN phone_models m ON m.id=t.phone_model_id WHERE ${where}`,
    )
      .bind(...args)
      .first<{ total: number }>(),
    c.env.DB.prepare(
      `SELECT t.id,t.invoice_no,t.client_uuid,t.status,t.subtotal_parts,t.subtotal_services,t.discount,t.total,t.payment_method,t.paid_amount,t.change_amount,t.complaint,t.created_at,t.paid_at,c.name AS customer_name,c.phone_number,m.brand AS phone_brand,m.model_name AS phone_model,u.name AS technician_name FROM transactions t LEFT JOIN customers c ON c.id=t.customer_id LEFT JOIN phone_models m ON m.id=t.phone_model_id LEFT JOIN users u ON u.id=t.technician_id WHERE ${where} ORDER BY t.created_at DESC LIMIT ?${args.length + 1} OFFSET ?${args.length + 2}`,
    )
      .bind(...args, limit, offset)
      .all(),
  ]);
  return c.json({
    data: rows.results,
    meta: { limit, offset, total: countRow?.total ?? 0, hasMore: offset + rows.results.length < (countRow?.total ?? 0) },
  });
});

transactionRoutes.post("/transactions", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, createSchema);
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const timestamp = now();
  const prior = await c.env.DB.prepare("SELECT id,invoice_no FROM transactions WHERE client_uuid=?1 AND shop_id=?2")
    .bind(input.clientUuid, shopId)
    .first<{ id: string; invoice_no: string }>();
  if (prior) return c.json({ data: await transactionDetail(c.env.DB, shopId, prior.id), duplicate: true });

  let customerId = input.customerId;
  let createCustomerRow = false;
  if (input.customerId) {
    const customer = await c.env.DB.prepare("SELECT id FROM customers WHERE id=?1 AND shop_id=?2")
      .bind(input.customerId, shopId)
      .first();
    if (!customer) fail(404, "CUSTOMER_NOT_FOUND", "Pelanggan tidak ditemukan.");
  } else if (input.customer) {
    if (input.customer.phoneNumber) {
      const existing = await c.env.DB.prepare("SELECT id FROM customers WHERE shop_id=?1 AND phone_number=?2 LIMIT 1")
        .bind(shopId, input.customer.phoneNumber)
        .first<{ id: string }>();
      customerId = existing?.id;
    }
    if (!customerId) {
      customerId = id();
      createCustomerRow = true;
    }
  }

  if (input.phoneModelId && !(await c.env.DB.prepare("SELECT id FROM phone_models WHERE id=?1").bind(input.phoneModelId).first())) {
    fail(404, "MODEL_NOT_FOUND", "Tipe HP tidak ditemukan.");
  }

  const lines: Line[] = [];
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    if (item.itemType === "sparepart") {
      const part = await c.env.DB.prepare(
        "SELECT id,name,sku,sell_price,cost_price,stock_qty FROM spareparts WHERE id=?1 AND shop_id=?2 AND is_active=1",
      )
        .bind(item.sparepartId, shopId)
        .first<{ id: string; name: string; sku: string; sell_price: number; cost_price: number; stock_qty: number }>();
      if (!part) fail(404, "SPAREPART_NOT_FOUND", "Sparepart tidak ditemukan.");
      const price = item.unitPrice ?? part.sell_price;
      if (!price) fail(422, "SELL_PRICE_REQUIRED", `Harga jual ${part.sku} belum diatur.`);
      quantities.set(part.id, (quantities.get(part.id) ?? 0) + item.qty);
      lines.push({
        id: id(),
        item_type: "sparepart",
        sparepart_id: part.id,
        service_catalog_id: null,
        item_name: part.name,
        qty: item.qty,
        unit_price: price,
        unit_cost: part.cost_price,
        line_total: item.qty * price,
      });
    } else {
      const service = await c.env.DB.prepare(
        "SELECT id,name,default_price FROM service_catalog WHERE id=?1 AND shop_id=?2 AND is_active=1",
      )
        .bind(item.serviceCatalogId, shopId)
        .first<{ id: string; name: string; default_price: number }>();
      if (!service) fail(404, "SERVICE_NOT_FOUND", "Jasa servis tidak ditemukan.");
      const price = item.unitPrice ?? service.default_price;
      lines.push({
        id: id(),
        item_type: "service",
        sparepart_id: null,
        service_catalog_id: service.id,
        item_name: service.name,
        qty: item.qty,
        unit_price: price,
        unit_cost: null,
        line_total: item.qty * price,
      });
    }
  }

  for (const [partId, qty] of quantities) {
    const part = await c.env.DB.prepare("SELECT sku,stock_qty FROM spareparts WHERE id=?1 AND shop_id=?2")
      .bind(partId, shopId)
      .first<{ sku: string; stock_qty: number }>();
    if (!part || part.stock_qty < qty) {
      fail(409, "INSUFFICIENT_STOCK", `Unit tidak cukup untuk ${part?.sku ?? "sparepart"}; stok tersedia ${part?.stock_qty ?? 0}.`);
    }
  }

  const subtotalParts = lines.filter((line) => line.item_type === "sparepart").reduce((sum, line) => sum + line.line_total, 0);
  const subtotalServices = lines.filter((line) => line.item_type === "service").reduce((sum, line) => sum + line.line_total, 0);
  const grossSubtotal = subtotalParts + subtotalServices;
  if (input.discount > grossSubtotal) {
    fail(422, "INVALID_DISCOUNT", "Diskon tidak boleh melebihi subtotal transaksi.");
  }
  if (input.scanLogId) {
    const ownedScan = await c.env.DB.prepare(
      "SELECT 1 AS ok FROM scan_logs s JOIN users u ON u.id=s.user_id WHERE s.id=?1 AND COALESCE(u.shop_id, u.id)=?2 LIMIT 1",
    )
      .bind(input.scanLogId, shopId)
      .first<{ ok: number }>();
    if (!ownedScan?.ok) {
      fail(404, "SCAN_NOT_FOUND", "Riwayat pindai tidak ditemukan.");
    }
  }
  const total = Math.max(0, grossSubtotal - input.discount);
  const status = input.paymentMethod && input.paidAmount >= total ? "paid" : "unpaid";
  const transactionId = id();
  const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const invoice = `INV-${day}-${transactionId.slice(0, 8).toUpperCase()}`;

  const statements: D1PreparedStatement[] = [];
  if (createCustomerRow && input.customer && customerId) {
    statements.push(
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO customers (id,shop_id,name,phone_number,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?5)",
      ).bind(customerId, shopId, input.customer.name, input.customer.phoneNumber ?? null, timestamp),
    );
  }
  statements.push(
    c.env.DB.prepare(
      "INSERT INTO transactions (id,shop_id,invoice_no,client_uuid,customer_id,technician_id,phone_model_id,device_identifier,complaint,status,subtotal_parts,subtotal_services,discount,total,payment_method,paid_amount,change_amount,scan_log_id,note,created_at,paid_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21)",
    ).bind(
      transactionId,
      shopId,
      invoice,
      input.clientUuid,
      customerId ?? null,
      user.id,
      input.phoneModelId ?? null,
      input.deviceIdentifier ?? null,
      input.complaint ?? null,
      status,
      subtotalParts,
      subtotalServices,
      input.discount,
      total,
      input.paymentMethod ?? null,
      input.paidAmount,
      status === "paid" ? Math.max(0, input.paidAmount - total) : 0,
      input.scanLogId ?? null,
      input.note ?? null,
      timestamp,
      status === "paid" ? timestamp : null,
    ),
  );
  for (const line of lines) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO transaction_items (id,transaction_id,item_type,sparepart_id,service_catalog_id,item_name,qty,unit_price,unit_cost,line_total) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
      ).bind(
        line.id,
        transactionId,
        line.item_type,
        line.sparepart_id,
        line.service_catalog_id,
        line.item_name,
        line.qty,
        line.unit_price,
        line.unit_cost,
        line.line_total,
      ),
    );
    if (line.item_type === "sparepart" && line.sparepart_id) {
      // Insert stock movement before decrementing stock so stock_movement_out_guard validates pre-decrement stock,
      // and UPDATE relies on spareparts_stock_guard + CHECK(stock_qty >= 0) to abort the batch atomically on races.
      statements.push(
        c.env.DB.prepare(
          "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,unit_price,reason,reference_type,reference_id,user_id,created_at) VALUES (?1,?2,?3,'out',?4,?5,?6,'Keluar karena servis','transaction',?7,?8,?9)",
        ).bind(id(), shopId, line.sparepart_id, line.qty, line.unit_cost, line.unit_price, transactionId, user.id, timestamp),
      );
      statements.push(
        c.env.DB.prepare(
          "UPDATE spareparts SET stock_qty=stock_qty-?1,stock_status=CASE WHEN stock_qty-?1<=0 THEN 'habis' WHEN stock_qty-?1<=low_stock_threshold OR stock_qty-?1<safe_stock_threshold THEN 'menipis' ELSE 'aman' END,updated_at=?2 WHERE id=?3 AND shop_id=?4",
        ).bind(line.qty, timestamp, line.sparepart_id, shopId),
      );
    }
  }
  try {
    await c.env.DB.batch(statements);
  } catch {
    fail(
      409,
      "TRANSACTION_CONFLICT",
      "Transaksi tidak tersimpan karena stok berubah atau nomor transaksi sudah dipakai. Muat ulang lalu coba lagi.",
    );
  }
  return c.json({ data: await transactionDetail(c.env.DB, shopId, transactionId) }, 201);
});

transactionRoutes.get("/transactions/:id", async (c) => {
  const result = await transactionDetail(c.env.DB, shopIdOf(c.get("user")), c.req.param("id"));
  if (!result) fail(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  return c.json({ data: result });
});

transactionRoutes.post("/transactions/:id/pay", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, paySchema);
  const transactionId = c.req.param("id");
  const shopId = shopIdOf(c.get("user"));
  const transaction = await c.env.DB.prepare(
    "SELECT id,status,total FROM transactions WHERE shop_id=?1 AND (id=?2 OR invoice_no=?2)",
  )
    .bind(shopId, transactionId)
    .first<{ id: string; status: string; total: number }>();
  if (!transaction) fail(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  if (transaction.status === "cancelled") fail(409, "ALREADY_CANCELLED", "Transaksi yang dibatalkan tidak dapat dibayar.");
  if (transaction.status === "paid") fail(409, "ALREADY_PAID", "Transaksi ini sudah lunas.");
  if (input.paidAmount < transaction.total) {
    fail(422, "INSUFFICIENT_PAYMENT", `Jumlah pembayaran minimal Rp ${transaction.total.toLocaleString("id-ID")}.`);
  }
  const timestamp = now();
  const changeAmount = Math.max(0, input.paidAmount - transaction.total);
  await c.env.DB.prepare(
    "UPDATE transactions SET status='paid',payment_method=?1,paid_amount=?2,change_amount=?3,paid_at=?4 WHERE id=?5 AND shop_id=?6 AND status='unpaid'",
  )
    .bind(input.paymentMethod, input.paidAmount, changeAmount, timestamp, transaction.id, shopId)
    .run();
  return c.json({ data: await transactionDetail(c.env.DB, shopId, transaction.id) });
});

transactionRoutes.post("/transactions/:id/cancel", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, cancelSchema);
  const transactionId = c.req.param("id");
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const timestamp = now();
  const transaction = await c.env.DB.prepare(
    "SELECT id,status FROM transactions WHERE shop_id=?1 AND (id=?2 OR invoice_no=?2)",
  )
    .bind(shopId, transactionId)
    .first<{ id: string; status: string }>();
  if (!transaction) fail(404, "NOT_FOUND", "Transaksi tidak ditemukan.");
  if (transaction.status === "cancelled") fail(409, "ALREADY_CANCELLED", "Transaksi sudah dibatalkan.");
  const items = await c.env.DB.prepare("SELECT * FROM transaction_items WHERE transaction_id=?1 AND item_type='sparepart'")
    .bind(transaction.id)
    .all<Line>();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare("INSERT INTO transaction_cancellations (transaction_id,user_id,reason,created_at) VALUES (?1,?2,?3,?4)").bind(
      transaction.id,
      user.id,
      input.reason ?? null,
      timestamp,
    ),
    c.env.DB.prepare("UPDATE transactions SET status='cancelled' WHERE id=?1 AND shop_id=?2 AND status!='cancelled'").bind(
      transaction.id,
      shopId,
    ),
  ];
  for (const item of items.results) {
    if (item.sparepart_id) {
      statements.push(
        c.env.DB.prepare(
          "UPDATE spareparts SET stock_qty=stock_qty+?1,stock_status=CASE WHEN stock_qty+?1<=0 THEN 'habis' WHEN stock_qty+?1<=low_stock_threshold OR stock_qty+?1<safe_stock_threshold THEN 'menipis' ELSE 'aman' END,updated_at=?2 WHERE id=?3 AND shop_id=?4",
        ).bind(item.qty, timestamp, item.sparepart_id, shopId),
      );
      statements.push(
        c.env.DB.prepare(
          "INSERT INTO stock_movements (id,shop_id,sparepart_id,movement_type,qty,unit_cost,unit_price,reason,reference_type,reference_id,user_id,created_at) VALUES (?1,?2,?3,'return',?4,?5,?6,?7,'transaction',?8,?9,?10)",
        ).bind(
          id(),
          shopId,
          item.sparepart_id,
          item.qty,
          item.unit_cost,
          item.unit_price,
          input.reason ?? "Pengembalian karena servis batal",
          transaction.id,
          user.id,
          timestamp,
        ),
      );
    }
  }
  try {
    await c.env.DB.batch(statements);
  } catch {
    fail(409, "ALREADY_CANCELLED", "Transaksi sudah dibatalkan atau stok tidak dapat dikembalikan.");
  }
  return c.json({ data: { id: transaction.id, status: "cancelled" } });
});
