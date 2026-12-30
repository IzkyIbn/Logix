import { Hono } from "hono";
import { requireAuth, shopIdOf } from "../lib/auth";
import { csvResponse, fail, now } from "../lib/http";
import type { AppEnv } from "../types";

function dateRange(period: string) {
  const end = new Date();
  const start = new Date(end);
  if (period === "month") start.setUTCDate(1);
  else start.setUTCDate(end.getUTCDate() - (period === "30d" ? 29 : 6));
  start.setUTCHours(0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString(), startDate: start, endDate: end };
}

function fillDailySeries(startDate: Date, endDate: Date, rows: { day: string; total: number; count: number }[]) {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  const result: { day: string; total: number; count: number }[] = [];
  const cursor = new Date(startDate);
  cursor.setUTCHours(0, 0, 0, 0);
  const limit = new Date(endDate);
  limit.setUTCHours(0, 0, 0, 0);
  while (cursor <= limit) {
    const key = cursor.toISOString().slice(0, 10);
    const existing = byDay.get(key);
    result.push({ day: key, total: existing?.total ?? 0, count: existing?.count ?? 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export const reportRoutes = new Hono<AppEnv>();
reportRoutes.use("*", requireAuth);

reportRoutes.get("/dashboard/summary", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const period = url.searchParams.get("period") ?? "7d";
  if (!["7d", "30d", "month"].includes(period)) {
    fail(422, "INVALID_PERIOD", "Periode harus 7d, 30d, atau month.");
  }
  const range = dateRange(period);
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayFrom = todayStart.toISOString();

  const [totals, todayTotals, partsCostRow, daily, bestParts, topServices, lowStock] = await Promise.all([
    c.env.DB.prepare(
      "SELECT COALESCE(SUM(total),0) AS sales,COUNT(*) AS transactions,COALESCE(SUM(subtotal_services),0) AS service_sales,COALESCE(SUM(subtotal_parts),0) AS part_sales,COALESCE(SUM(discount),0) AS discount FROM transactions WHERE shop_id=?1 AND status='paid' AND created_at>=?2 AND created_at<=?3",
    )
      .bind(shopId, range.from, range.to)
      .first<Record<string, number>>(),
    c.env.DB.prepare(
      "SELECT COALESCE(SUM(total),0) AS sales,COUNT(*) AS transactions FROM transactions WHERE shop_id=?1 AND status='paid' AND created_at>=?2 AND created_at<=?3",
    )
      .bind(shopId, todayFrom, range.to)
      .first<Record<string, number>>(),
    c.env.DB.prepare(
      "SELECT COALESCE(SUM(COALESCE(i.unit_cost,0)*i.qty),0) AS parts_cost FROM transaction_items i JOIN transactions t ON t.id=i.transaction_id WHERE t.shop_id=?1 AND i.item_type='sparepart' AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3",
    )
      .bind(shopId, range.from, range.to)
      .first<{ parts_cost: number }>(),
    c.env.DB.prepare(
      "SELECT substr(created_at,1,10) AS day,COALESCE(SUM(total),0) AS total,COUNT(*) AS count FROM transactions WHERE shop_id=?1 AND status='paid' AND created_at>=?2 AND created_at<=?3 GROUP BY substr(created_at,1,10) ORDER BY day",
    )
      .bind(shopId, range.from, range.to)
      .all<{ day: string; total: number; count: number }>(),
    c.env.DB.prepare(
      "SELECT p.id,p.sku,p.name,SUM(i.qty) AS qty,SUM(i.line_total) AS sales FROM transaction_items i JOIN transactions t ON t.id=i.transaction_id JOIN spareparts p ON p.id=i.sparepart_id WHERE t.shop_id=?1 AND i.item_type='sparepart' AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3 GROUP BY p.id ORDER BY qty DESC, sales DESC LIMIT 5",
    )
      .bind(shopId, range.from, range.to)
      .all(),
    c.env.DB.prepare(
      "SELECT COALESCE(i.service_catalog_id, i.item_name) AS id, i.item_name AS name, SUM(i.qty) AS count, SUM(i.line_total) AS sales FROM transaction_items i JOIN transactions t ON t.id=i.transaction_id WHERE t.shop_id=?1 AND i.item_type='service' AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3 GROUP BY COALESCE(i.service_catalog_id, i.item_name), i.item_name ORDER BY count DESC, sales DESC LIMIT 5",
    )
      .bind(shopId, range.from, range.to)
      .all(),
    c.env.DB.prepare(
      "SELECT id,sku,name,category,stock_qty,low_stock_threshold,safe_stock_threshold,stock_status FROM spareparts WHERE shop_id=?1 AND is_active=1 AND stock_status IN ('habis','menipis') ORDER BY CASE stock_status WHEN 'habis' THEN 0 ELSE 1 END,stock_qty,name LIMIT 20",
    )
      .bind(shopId)
      .all(),
  ]);

  const totalSales = totals?.sales ?? 0;
  const txCount = totals?.transactions ?? 0;
  const partsCost = partsCostRow?.parts_cost ?? 0;
  const grossProfit = totalSales - partsCost;

  return c.json({
    data: {
      period,
      from: range.from,
      to: range.to,
      today: {
        sales: todayTotals?.sales ?? 0,
        transactions: todayTotals?.transactions ?? 0,
      },
      sales: totalSales,
      transactions: txCount,
      averageTicket: txCount ? Math.round(totalSales / txCount) : 0,
      grossProfit,
      composition: {
        services: totals?.service_sales ?? 0,
        parts: totals?.part_sales ?? 0,
      },
      daily: fillDailySeries(range.startDate, range.endDate, daily.results),
      bestSellingParts: bestParts.results,
      topServices: topServices.results,
      lowStock: lowStock.results,
      syncedAt: now(),
    },
  });
});

reportRoutes.get("/reports/profit", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const range = dateRange(url.searchParams.get("period") ?? "30d");
  const from = url.searchParams.get("from") ?? range.from;
  const to = url.searchParams.get("to") ?? range.to;

  const [totals, parts] = await Promise.all([
    c.env.DB.prepare(
      "SELECT COUNT(*) AS transaction_count, COALESCE(SUM(t.subtotal_services),0) AS service_revenue, COALESCE(SUM(t.subtotal_parts),0) AS part_revenue, COALESCE(SUM(t.discount),0) AS discount, COALESCE(SUM(t.total),0) AS net_revenue FROM transactions t WHERE t.shop_id=?1 AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3",
    )
      .bind(shopId, from, to)
      .first<Record<string, number>>(),
    c.env.DB.prepare(
      "SELECT COALESCE(SUM(COALESCE(i.unit_cost,0)*i.qty),0) AS parts_cost, COALESCE(SUM(i.line_total-COALESCE(i.unit_cost,0)*i.qty),0) AS parts_profit FROM transaction_items i JOIN transactions t ON t.id=i.transaction_id WHERE t.shop_id=?1 AND i.item_type='sparepart' AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3",
    )
      .bind(shopId, from, to)
      .first<Record<string, number>>(),
  ]);

  const netRevenue = totals?.net_revenue ?? 0;
  const partsCost = parts?.parts_cost ?? 0;
  return c.json({
    data: {
      transactionCount: totals?.transaction_count ?? 0,
      service_revenue: totals?.service_revenue ?? 0,
      part_revenue: totals?.part_revenue ?? 0,
      discount: totals?.discount ?? 0,
      net_revenue: netRevenue,
      parts_cost: partsCost,
      parts_profit: parts?.parts_profit ?? 0,
      grossProfit: netRevenue - partsCost,
      from,
      to,
    },
  });
});

reportRoutes.get("/reports/stock", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const range = dateRange(url.searchParams.get("period") ?? "30d");
  const from = url.searchParams.get("from") ?? range.from;
  const to = url.searchParams.get("to") ?? range.to;

  const [summary, movementsSummary, slow] = await Promise.all([
    c.env.DB.prepare(
      "SELECT COUNT(*) AS item_count, COALESCE(SUM(stock_qty),0) AS units, COALESCE(SUM(stock_qty*cost_price),0) AS inventory_value, COALESCE(SUM(CASE WHEN stock_status='habis' THEN 1 ELSE 0 END),0) AS out_of_stock, COALESCE(SUM(CASE WHEN stock_status='menipis' THEN 1 ELSE 0 END),0) AS low_stock, COALESCE(SUM(CASE WHEN sell_price=0 THEN 1 ELSE 0 END),0) AS missing_sell_price FROM spareparts WHERE shop_id=?1 AND is_active=1",
    )
      .bind(shopId)
      .first<Record<string, number>>(),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS total_movements, COALESCE(SUM(CASE WHEN movement_type='in' THEN qty ELSE 0 END),0) AS in_units, COALESCE(SUM(CASE WHEN movement_type='out' THEN qty ELSE 0 END),0) AS out_units, COALESCE(SUM(CASE WHEN movement_type='return' THEN qty ELSE 0 END),0) AS return_units, COALESCE(SUM(CASE WHEN movement_type='adjust' THEN qty ELSE 0 END),0) AS adjust_units FROM stock_movements WHERE shop_id=?1 AND created_at>=?2 AND created_at<=?3",
    )
      .bind(shopId, from, to)
      .first<Record<string, number>>(),
    c.env.DB.prepare(
      "SELECT p.id,p.sku,p.name,p.category,p.stock_qty,p.cost_price,COALESCE(SUM(CASE WHEN m.movement_type='out' THEN m.qty ELSE 0 END),0) AS moved_units FROM spareparts p LEFT JOIN stock_movements m ON m.sparepart_id=p.id AND m.shop_id=p.shop_id AND m.created_at>=?2 AND m.created_at<=?3 WHERE p.shop_id=?1 AND p.is_active=1 GROUP BY p.id ORDER BY moved_units ASC, p.stock_qty DESC, p.name LIMIT 25",
    )
      .bind(shopId, from, to)
      .all(),
  ]);

  return c.json({
    data: {
      summary,
      movementsSummary,
      slowMoving: slow.results,
      from,
      to,
    },
  });
});

reportRoutes.get("/reports/export", async (c) => {
  const shopId = shopIdOf(c.get("user"));
  const url = new URL(c.req.url);
  const type = url.searchParams.get("type") ?? "spareparts";
  const range = dateRange(url.searchParams.get("period") ?? "30d");
  const from = url.searchParams.get("from") ?? range.from;
  const to = url.searchParams.get("to") ?? range.to;

  if (type === "spareparts") {
    const rows = await c.env.DB.prepare(
      "SELECT shop,sku,name,category,phone_brands,part_brand,supplier_code,cost_price,sell_price,margin,stock_qty,low_stock_threshold,safe_stock_threshold,stock_status,shelf_location FROM spareparts WHERE shop_id=?1 AND is_active=1 ORDER BY category,name",
    )
      .bind(shopId)
      .all<Record<string, unknown>>();
    return csvResponse(rows.results, "logix-stok-sparepart.csv", [
      "shop",
      "sku",
      "name",
      "category",
      "phone_brands",
      "part_brand",
      "supplier_code",
      "cost_price",
      "sell_price",
      "margin",
      "stock_qty",
      "low_stock_threshold",
      "safe_stock_threshold",
      "stock_status",
      "shelf_location",
    ]);
  }
  if (type === "transactions") {
    const rows = await c.env.DB.prepare(
      "SELECT invoice_no,status,subtotal_parts,subtotal_services,discount,total,payment_method,paid_amount,change_amount,created_at,paid_at FROM transactions WHERE shop_id=?1 AND created_at>=?2 AND created_at<=?3 ORDER BY created_at DESC LIMIT 10000",
    )
      .bind(shopId, from, to)
      .all<Record<string, unknown>>();
    return csvResponse(rows.results, "logix-transaksi.csv", [
      "invoice_no",
      "status",
      "subtotal_parts",
      "subtotal_services",
      "discount",
      "total",
      "payment_method",
      "paid_amount",
      "change_amount",
      "created_at",
      "paid_at",
    ]);
  }
  if (type === "movements") {
    const rows = await c.env.DB.prepare(
      "SELECT p.sku,p.name,m.movement_type,m.qty,m.unit_cost,m.unit_price,m.reason,m.reference_type,m.note,m.created_at,u.name AS recorded_by FROM stock_movements m JOIN spareparts p ON p.id=m.sparepart_id JOIN users u ON u.id=m.user_id WHERE m.shop_id=?1 AND m.created_at>=?2 AND m.created_at<=?3 ORDER BY m.created_at DESC LIMIT 10000",
    )
      .bind(shopId, from, to)
      .all<Record<string, unknown>>();
    return csvResponse(rows.results, "logix-mutasi-stok.csv", [
      "sku",
      "name",
      "movement_type",
      "qty",
      "unit_cost",
      "unit_price",
      "reason",
      "reference_type",
      "note",
      "created_at",
      "recorded_by",
    ]);
  }
  if (type === "profit") {
    const rows = await c.env.DB.prepare(
      "SELECT t.invoice_no, t.created_at, t.subtotal_services, t.subtotal_parts, t.discount, t.total AS net_revenue, COALESCE(SUM(CASE WHEN i.item_type='sparepart' THEN COALESCE(i.unit_cost,0)*i.qty ELSE 0 END),0) AS parts_cost, t.total - COALESCE(SUM(CASE WHEN i.item_type='sparepart' THEN COALESCE(i.unit_cost,0)*i.qty ELSE 0 END),0) AS gross_profit FROM transactions t LEFT JOIN transaction_items i ON i.transaction_id=t.id WHERE t.shop_id=?1 AND t.status='paid' AND t.created_at>=?2 AND t.created_at<=?3 GROUP BY t.id ORDER BY t.created_at DESC LIMIT 10000",
    )
      .bind(shopId, from, to)
      .all<Record<string, unknown>>();
    return csvResponse(rows.results, "logix-laba-kotor.csv", [
      "invoice_no",
      "created_at",
      "subtotal_services",
      "subtotal_parts",
      "discount",
      "net_revenue",
      "parts_cost",
      "gross_profit",
    ]);
  }
  fail(422, "INVALID_EXPORT_TYPE", "Jenis ekspor tidak dikenal.");
});
