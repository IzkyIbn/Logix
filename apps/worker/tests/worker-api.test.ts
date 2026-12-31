import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

const workerDir = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = 18787 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}`;
const origin = "logix://";
const persistDir = mkdtempSync(join(tmpdir(), "logix-worker-test-"));
const testSecret = "logix-test-secret-0123456789abcdef0123456789abcdef";

let server: ChildProcess | null = null;
let serverLogs = "";

// Tiny valid 1x1 PNG bytes for R2 upload tests
const TINY_PNG = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196,
  137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 248, 207, 192, 240, 31, 0, 5, 0, 1, 255, 137, 153, 61, 29, 0, 0, 0,
  0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

function makeDistinctPng(seed: number): Uint8Array {
  // Append deterministic trailing marker bytes so SHA-256 differs per photo while keeping a valid PNG header.
  const out = new Uint8Array(TINY_PNG.length + 8);
  out.set(TINY_PNG, 0);
  out[TINY_PNG.length] = (seed >> 24) & 0xff;
  out[TINY_PNG.length + 1] = (seed >> 16) & 0xff;
  out[TINY_PNG.length + 2] = (seed >> 8) & 0xff;
  out[TINY_PNG.length + 3] = seed & 0xff;
  out[TINY_PNG.length + 4] = 0x4c;
  out[TINY_PNG.length + 5] = 0x47;
  out[TINY_PNG.length + 6] = 0x58;
  out[TINY_PNG.length + 7] = seed % 251;
  return out;
}

function wranglerBin() {
  return process.platform === "win32"
    ? resolve(workerDir, "node_modules/.bin/wrangler.cmd")
    : resolve(workerDir, "node_modules/.bin/wrangler");
}

async function waitForHealth(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Wrangler dev server failed to start on ${baseUrl}\n${serverLogs}`);
}

async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; token?: string; body?: unknown; form?: FormData; originHeader?: string | null } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.originHeader !== null) headers["expo-origin"] = options.originHeader ?? origin;
  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });
  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? ((await response.json()) as { data?: T; error?: { code: string; message: string }; meta?: Record<string, unknown>; duplicate?: boolean })
    : await response.text();
  return { status: response.status, headers: response.headers, body: data };
}

before(async () => {
  const migrate = spawnSync(
    wranglerBin(),
    ["d1", "migrations", "apply", "logix", "--local", "--persist-to", persistDir],
    { cwd: workerDir, encoding: "utf8", shell: process.platform === "win32" },
  );
  assert.equal(migrate.status, 0, `D1 migration failed:\n${migrate.stdout}\n${migrate.stderr}`);

  server = spawn(
    wranglerBin(),
    [
      "dev",
      "--local",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--persist-to",
      persistDir,
      "--var",
      `JWT_SECRET:${testSecret}`,
      "--var",
      "APP_ORIGIN:logix://",
      "--var",
      "ENVIRONMENT:development",
      "--var",
      "AI_GATEWAY_ID:",
    ],
    { cwd: workerDir, shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] },
  );
  server.stdout?.on("data", (chunk) => {
    serverLogs += String(chunk);
  });
  server.stderr?.on("data", (chunk) => {
    serverLogs += String(chunk);
  });
  await waitForHealth();
});

after(async () => {
  if (server && server.pid) {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
    } else {
      server.kill("SIGTERM");
    }
  }
  await new Promise((r) => setTimeout(r, 400));
  rmSync(persistDir, { recursive: true, force: true });
});

test("Full Logix Worker API end-to-end flows", async () => {
  const health = await api<{ status: string; service: string }>("/api/health");
  assert.equal(health.status, 200);
  assert.equal((health.body as { data: { service: string } }).data.service, "logix-api");

  const statusBefore = await api<{ hasOwner: boolean }>("/api/auth/status");
  assert.equal(statusBefore.status, 200);
  assert.equal((statusBefore.body as { data: { hasOwner: boolean } }).data.hasOwner, false);

  const reg = await api<{ token: string; user: { id: string; username: string; role: string } }>("/api/auth/register", {
    method: "POST",
    body: { name: "Toko Owner Satu", username: "kyy_owner", password: "Password123!", phone: "081200001111" },
  });
  assert.equal(reg.status, 201);
  const ownerToken = (reg.body as { data: { token: string } }).data.token;
  assert.ok(ownerToken);
  assert.equal((reg.body as { data: { user: { username: string } } }).data.user.username, "kyy_owner");

  // Clean empty start verification: fresh account starts with zero shop stock, services, transactions, customers, history, movements.
  const [initParts, initSvcs, initTx, initCust, initScanHist, initMov, initSettings] = await Promise.all([
    api<unknown[]>("/api/spareparts", { token: ownerToken }),
    api<unknown[]>("/api/services", { token: ownerToken }),
    api<unknown[]>("/api/transactions", { token: ownerToken }),
    api<unknown[]>("/api/customers", { token: ownerToken }),
    api<unknown[]>("/api/scans/history", { token: ownerToken }),
    api<unknown[]>("/api/stock/movements", { token: ownerToken }),
    api<{ shop_name: string }>("/api/settings", { token: ownerToken }),
  ]);
  assert.equal((initParts.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 spareparts");
  assert.equal((initSvcs.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 services");
  assert.equal((initTx.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 transactions");
  assert.equal((initCust.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 customers");
  assert.equal((initScanHist.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 scan history");
  assert.equal((initMov.body as { data: unknown[] }).data.length, 0, "Fresh install must start with 0 stock movements");
  assert.equal((initSettings.body as { data: { shop_name: string } }).data.shop_name, "Toko Owner Satu");

  const regDup = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Duplicate", username: "KYY_OWNER", password: "Password123!" },
  });
  assert.equal(regDup.status, 409);

  const regSecond = await api<{ token: string; user: { id: string; username: string } }>("/api/auth/register", {
    method: "POST",
    body: { name: "Akun Baru", username: "akun_baru", password: "Password123!" },
  });
  assert.equal(regSecond.status, 201);
  const secondToken = (regSecond.body as { data: { token: string } }).data.token;
  assert.ok(secondToken);

  const delWrong = await api("/api/auth/account", {
    method: "DELETE",
    token: secondToken,
    body: { password: "WrongPassword!" },
  });
  assert.equal(delWrong.status, 422);

  const delOk = await api<{ deleted: boolean }>("/api/auth/account", {
    method: "DELETE",
    token: secondToken,
    body: { password: "Password123!" },
  });
  assert.equal(delOk.status, 200);
  assert.equal((delOk.body as { data: { deleted: boolean } }).data.deleted, true);

  const secondRevoked = await api("/api/auth/session", { token: secondToken });
  assert.equal(secondRevoked.status, 401);

  const statusAfter = await api<{ hasOwner: boolean; registrationOpen: boolean }>("/api/auth/status");
  assert.equal((statusAfter.body as { data: { hasOwner: boolean } }).data.hasOwner, true);
  assert.equal((statusAfter.body as { data: { registrationOpen: boolean } }).data.registrationOpen, true);

  const unauth = await api("/api/spareparts");
  assert.equal(unauth.status, 401);

  const badOrigin = await api("/api/customers", {
    method: "POST",
    token: ownerToken,
    originHeader: "https://evil.example",
    body: { name: "Bad Origin" },
  });
  assert.equal(badOrigin.status, 403);

  const techCreate = await api<{ id: string; username: string }>("/api/technicians", {
    method: "POST",
    token: ownerToken,
    body: { name: "Teknisi Andi", username: "andi_teknisi", password: "Password123!" },
  });
  assert.equal(techCreate.status, 201);
  const techId = (techCreate.body as { data: { id: string } }).data.id;
  assert.equal((techCreate.body as { data: { username: string } }).data.username, "andi_teknisi");

  const techDup = await api("/api/technicians", {
    method: "POST",
    token: ownerToken,
    body: { name: "Teknisi Duplikat", username: "andi_teknisi", password: "Password123!" },
  });
  assert.equal(techDup.status, 409);

  const techLogin = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: { username: "andi_teknisi", password: "Password123!" },
  });
  assert.equal(techLogin.status, 200);
  const techToken = (techLogin.body as { data: { token: string } }).data.token;

  const techForbidden = await api("/api/technicians", { token: techToken });
  assert.equal(techForbidden.status, 403);

  const techDisable = await api(`/api/technicians/${techId}`, {
    method: "PATCH",
    token: ownerToken,
    body: { isActive: false },
  });
  assert.equal(techDisable.status, 200);
  const techRevoked = await api("/api/auth/session", { token: techToken });
  assert.equal(techRevoked.status, 401);

  const photoForm = new FormData();
  photoForm.append("file", new File([TINY_PNG], "avatar.png", { type: "image/png" }));
  const photoUpload = await api<{ avatarKey: string; avatarUrl: string }>("/api/profile/photo", {
    method: "POST",
    token: ownerToken,
    form: photoForm,
  });
  assert.equal(photoUpload.status, 200);
  const { avatarKey, avatarUrl } = (photoUpload.body as { data: { avatarKey: string; avatarUrl: string } }).data;
  assert.ok(avatarUrl.includes("sig="));

  const signedRead = await fetch(`${baseUrl}${avatarUrl}`);
  assert.equal(signedRead.status, 200);
  const unsignedRead = await fetch(`${baseUrl}/api/files/${encodeURIComponent(avatarKey)}`);
  assert.equal(unsignedRead.status, 401);

  const modelsRes = await api<unknown[]>("/api/phone-models?limit=300", { token: ownerToken });
  assert.equal(modelsRes.status, 200);
  const modelList = (modelsRes.body as { data: unknown[]; meta: { total: number } }).data;
  assert.ok(modelList.length >= 200, `Expected >= 200 seeded models, got ${modelList.length}`);

  const refreshRes = await api<{ addedModels: number }>("/api/phone-models/refresh-catalog", {
    method: "POST",
    token: ownerToken,
  });
  assert.equal(refreshRes.status, 200);
  assert.equal((refreshRes.body as { data: { addedModels: number } }).data.addedModels, 0);

  const createPart = await api<{ id: string; stockStatus: string }>("/api/spareparts", {
    method: "POST",
    token: ownerToken,
    body: {
      sku: "TEST-LCD-01",
      name: "LCD+TS SAMSUNG GALAXY A12 SM-A125F ORI SUPER/99901",
      category: "LCD",
      phoneBrands: "Samsung",
      partBrand: "ORI Super",
      costPrice: 110000,
      sellPrice: 250000,
      stockQty: 1,
      lowStockThreshold: 1,
      safeStockThreshold: 2,
      shelfLocation: "Rak A1",
    },
  });
  assert.equal(createPart.status, 201);
  const partId = (createPart.body as { data: { id: string } }).data.id;

  // Regression check: removing the final unit must pass stock_movement_out_guard.
  const outLast = await api<{ stockQty: number; stockStatus: string }>("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "out", qty: 1, reason: "Rusak tes" },
  });
  assert.equal(outLast.status, 201, `Expected last-unit stock-out to succeed, got ${JSON.stringify(outLast.body)}`);
  assert.equal((outLast.body as { data: { stockQty: number } }).data.stockQty, 0);
  assert.equal((outLast.body as { data: { stockStatus: string } }).data.stockStatus, "habis");

  const outEmpty = await api("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "out", qty: 1, reason: "Harus gagal" },
  });
  assert.equal(outEmpty.status, 409);

  const restock = await api<{ stockQty: number }>("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "in", qty: 1, unitCost: 110000, supplier: "Distributor Jaya" },
  });
  assert.equal(restock.status, 201);
  assert.equal((restock.body as { data: { stockQty: number } }).data.stockQty, 1);

  const extract = await api<{ sparepartId: string; models: { modelId: string }[] }[]>(
    "/api/spareparts/extract-compatibility",
    {
      method: "POST",
      token: ownerToken,
      body: { sparepartIds: [partId] },
    },
  );
  assert.equal(extract.status, 200);
  const extractedModels = (extract.body as { data: { models: { modelId: string }[] }[] }).data[0].models;
  assert.ok(extractedModels.some((m) => m.modelId === "model-samsung-galaxy-a12"));

  const csvContent = [
    "Toko,SKU,Nama,Kategori,Merek HP,Merek Part,Stok,Menipis ≤,Aman ≥,Modal,Jual",
    "Kyy,IMP-001,BATERAI REDMI NOTE 10 BN59,Baterai,Xiaomi / Redmi,ORI,3,1,2,65000,0",
  ].join("\n");
  const importForm = new FormData();
  importForm.append("file", new File([csvContent], "stok.csv", { type: "text/csv" }));
  const preview = await api<{ newCount: number; missingPriceCount: number; rows: unknown[] }>(
    "/api/spareparts/import/preview",
    { method: "POST", token: ownerToken, form: importForm },
  );
  assert.equal(preview.status, 200);
  assert.equal((preview.body as { data: { newCount: number } }).data.newCount, 1);
  assert.equal((preview.body as { data: { missingPriceCount: number } }).data.missingPriceCount, 1);

  // Mobile Expo SDK 58 sends JSON base64 for CSV/Excel preview, and >100 SKUs must stay within D1's 100-param limit.
  const bulkCsvLines = ["SKU;Nama;Kategori;Stok;Modal;Jual"];
  for (let i = 1; i <= 110; i++) {
    bulkCsvLines.push(`BULK-${String(i).padStart(3, "0")};Sparepart Uji ${i};LCD;2;50000;85000`);
  }
  const bulkCsvBase64 = Buffer.from(bulkCsvLines.join("\n"), "utf8").toString("base64");
  const jsonPreview = await api<{ fileName: string; totalRows: number; newCount: number; invalidCount: number }>(
    "/api/spareparts/import/preview",
    {
      method: "POST",
      token: ownerToken,
      body: {
        fileName: "stok-indo.csv",
        mimeType: "text/csv",
        fileBase64: bulkCsvBase64,
      },
    },
  );
  assert.equal(jsonPreview.status, 200);
  assert.equal((jsonPreview.body as { data: { fileName: string } }).data.fileName, "stok-indo.csv");
  assert.equal((jsonPreview.body as { data: { totalRows: number } }).data.totalRows, 110);
  assert.equal((jsonPreview.body as { data: { newCount: number } }).data.newCount, 110);
  assert.equal((jsonPreview.body as { data: { invalidCount: number } }).data.invalidCount, 0);

  const lcdServiceCreate = await api<{ id: string }>("/api/services", {
    method: "POST",
    token: ownerToken,
    body: { name: "Ganti LCD", defaultPrice: 150000, estimatedMinutes: 90 },
  });
  assert.equal(lcdServiceCreate.status, 201);
  const lcdServiceId = (lcdServiceCreate.body as { data: { id: string } }).data.id;

  const clientUuid = crypto.randomUUID();
  const txCreate = await api<{ id: string; invoice_no: string; status: string; total: number }>("/api/transactions", {
    method: "POST",
    token: ownerToken,
    body: {
      clientUuid,
      customer: { name: "Budi Pelanggan", phoneNumber: "08123456789" },
      phoneModelId: "model-samsung-galaxy-a12",
      complaint: "LCD retak",
      discount: 20000,
      items: [
        { itemType: "sparepart", sparepartId: partId, qty: 1 },
        { itemType: "service", serviceCatalogId: lcdServiceId, qty: 1 },
      ],
    },
  });
  assert.equal(txCreate.status, 201, `Transaction create failed: ${JSON.stringify(txCreate.body)}`);
  const tx = (txCreate.body as { data: { id: string; status: string; total: number } }).data;
  assert.equal(tx.status, "unpaid");
  assert.equal(tx.total, 250000 + 150000 - 20000);

  const txRetry = await api("/api/transactions", {
    method: "POST",
    token: ownerToken,
    body: {
      clientUuid,
      items: [{ itemType: "sparepart", sparepartId: partId, qty: 1 }],
    },
  });
  assert.equal(txRetry.status, 200);
  assert.equal((txRetry.body as { duplicate?: boolean }).duplicate, true);

  const txPay = await api<{ status: string; change_amount: number }>(`/api/transactions/${tx.id}/pay`, {
    method: "POST",
    token: ownerToken,
    body: { paymentMethod: "cash", paidAmount: 400000 },
  });
  assert.equal(txPay.status, 200);
  assert.equal((txPay.body as { data: { status: string; change_amount: number } }).data.status, "paid");
  assert.equal((txPay.body as { data: { change_amount: number } }).data.change_amount, 20000);

  const dash = await api<{ sales: number; grossProfit: number; today: { transactions: number }; daily: unknown[] }>(
    "/api/dashboard/summary?period=7d",
    { token: ownerToken },
  );
  assert.equal(dash.status, 200);
  const dashData = (dash.body as { data: { sales: number; grossProfit: number; today: { transactions: number }; daily: unknown[] } }).data;
  assert.equal(dashData.sales, 380000);
  assert.equal(dashData.grossProfit, 380000 - 110000);
  assert.equal(dashData.today.transactions, 1);
  assert.equal(dashData.daily.length, 7);

  const txCancel = await api(`/api/transactions/${tx.id}/cancel`, {
    method: "POST",
    token: ownerToken,
    body: { reason: "Pelanggan batal" },
  });
  assert.equal(txCancel.status, 200);
  const partAfterCancel = await api<{ stockQty: number }>(`/api/spareparts/${partId}`, { token: ownerToken });
  assert.equal((partAfterCancel.body as { data: { stockQty: number } }).data.stockQty, 1);

  const lookup = await api<{ codeMatch: string; candidates: { id: string }[]; compatibleSpareparts: unknown[] }>(
    "/api/scans/lookup-code?code=SM-A125F",
    { token: ownerToken },
  );
  assert.equal(lookup.status, 200);
  assert.equal((lookup.body as { data: { codeMatch: string } }).data.codeMatch, "exact");
  assert.equal((lookup.body as { data: { candidates: { id: string }[] } }).data.candidates[0].id, "model-samsung-galaxy-a12");

  const scanForm = new FormData();
  scanForm.append("file", new File([TINY_PNG], "back.png", { type: "image/png" }));
  const scanRes = await api<{ scanLogId: string; imageUrl: string }>("/api/scans", {
    method: "POST",
    token: ownerToken,
    form: scanForm,
  });
  assert.equal(scanRes.status, 201);
  const scanLogId = (scanRes.body as { data: { scanLogId: string } }).data.scanLogId;

  const jsonScan = await api<{
    brandHint: string | null;
    photoCount: number;
    certainty: string;
    candidates: { brand: string; modelName: string }[];
  }>("/api/scans", {
    method: "POST",
    token: ownerToken,
    body: {
      imageBase64: Buffer.from(TINY_PNG).toString("base64"),
      mimeType: "image/png",
      brandHint: "OPPO",
      modelHint: "A57",
      extraImages: [
        { role: "camera_closeup", imageBase64: Buffer.from(TINY_PNG).toString("base64"), mimeType: "image/png" },
        { role: "frame_ports", imageBase64: Buffer.from(TINY_PNG).toString("base64"), mimeType: "image/png" },
      ],
    },
  });
  assert.equal(jsonScan.status, 201, `Expected JSON base64 scan to succeed, got ${JSON.stringify(jsonScan.body)}`);
  const jsonScanData = (jsonScan.body as {
    data: { brandHint: string | null; photoCount: number; certainty: string; candidates: { brand: string; modelName: string }[] };
  }).data;
  assert.equal(jsonScanData.brandHint, "OPPO");
  assert.equal(jsonScanData.photoCount, 3);
  assert.ok(["exact_code", "confident", "uncertain"].includes(jsonScanData.certainty));
  assert.ok(jsonScanData.candidates.length >= 1);
  assert.equal(jsonScanData.candidates[0].brand, "OPPO");
  assert.ok(jsonScanData.candidates[0].modelName.includes("A57"));

  const brandOnlyScan = await api<{
    brandHint: string | null;
    candidates: { brand: string }[];
    questions: unknown[];
  }>("/api/scans", {
    method: "POST",
    token: ownerToken,
    body: {
      imageBase64: Buffer.from(TINY_PNG).toString("base64"),
      mimeType: "image/png",
      brandHint: "Vivo",
    },
  });
  assert.equal(brandOnlyScan.status, 201);
  const brandOnlyData = (brandOnlyScan.body as { data: { brandHint: string | null; candidates: { brand: string }[]; questions: unknown[] } }).data;
  assert.equal(brandOnlyData.brandHint, "Vivo");
  assert.ok(brandOnlyData.candidates.length >= 1);
  assert.equal(brandOnlyData.candidates[0].brand, "Vivo");

  const correction = await api<{ learned: boolean }>(`/api/scans/${scanLogId}/correction`, {
    method: "POST",
    token: ownerToken,
    body: { correctModelId: "model-samsung-galaxy-a12", correctCode: "SM-A125F" },
  });
  assert.equal(correction.status, 200);
  assert.equal((correction.body as { data: { learned: boolean } }).data.learned, true);

  // Re-sending the exact same corrected photo must immediately return the corrected model (with or without brandHint).
  const rescanSameForm = new FormData();
  rescanSameForm.append("file", new File([TINY_PNG], "back.png", { type: "image/png" }));
  const rescanSame = await api<{
    reused: boolean;
    certainty: string;
    confidence: number;
    questions: unknown[];
    candidates: { id: string; score: number }[];
  }>("/api/scans", {
    method: "POST",
    token: ownerToken,
    form: rescanSameForm,
  });
  assert.equal(rescanSame.status, 200);
  const rescanSameData = (rescanSame.body as {
    data: { reused: boolean; certainty: string; confidence: number; questions: unknown[]; candidates: { id: string; score: number }[] };
  }).data;
  assert.equal(rescanSameData.reused, true);
  assert.equal(rescanSameData.certainty, "confident");
  assert.equal(rescanSameData.candidates[0].id, "model-samsung-galaxy-a12");
  assert.equal(rescanSameData.candidates[0].score, 1);
  assert.equal(rescanSameData.questions.length, 0);

  const rescanDiffHint = await api<{
    reused: boolean;
    candidates: { id: string; score: number }[];
  }>("/api/scans", {
    method: "POST",
    token: ownerToken,
    body: {
      imageBase64: Buffer.from(TINY_PNG).toString("base64"),
      mimeType: "image/png",
      brandHint: "OPPO",
    },
  });
  assert.equal(rescanDiffHint.status, 200);
  const rescanDiffData = (rescanDiffHint.body as { data: { reused: boolean; candidates: { id: string; score: number }[] } }).data;
  assert.equal(rescanDiffData.reused, true);
  assert.equal(rescanDiffData.candidates[0].id, "model-samsung-galaxy-a12");
  assert.equal(rescanDiffData.candidates[0].score, 1);

  const summary = await api<{ correctionCount: number; correctionsByModel: unknown[] }>("/api/scans/learning-summary", {
    token: ownerToken,
  });
  assert.equal(summary.status, 200);
  assert.equal((summary.body as { data: { correctionCount: number } }).data.correctionCount, 1);
  assert.ok((summary.body as { data: { correctionsByModel: unknown[] } }).data.correctionsByModel.length >= 1);

  for (const type of ["spareparts", "transactions", "movements", "profit"]) {
    const exp = await fetch(`${baseUrl}/api/reports/export?type=${type}`, {
      headers: { Authorization: `Bearer ${ownerToken}`, "expo-origin": origin },
    });
    assert.equal(exp.status, 200, `Export ${type} failed`);
    const bytes = new Uint8Array(await exp.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], `Export ${type} should start with UTF-8 BOM`);
    const text = new TextDecoder("utf-8").decode(bytes);
    assert.ok(text.includes(","), `Export ${type} should contain CSV columns`);
  }

  // PRD completeness checks: import commit, compatibility manual link, movements date filter,
  // services CRUD, customers CRUD, shop settings RBAC, profit/stock reports, custom model code,
  // scan confirm & history, profile username change, password change, and account deletion with scans.
  const importCommit = await api<{ createdCount: number; updatedCount: number; skippedCount: number }>(
    "/api/spareparts/import/commit",
    {
      method: "POST",
      token: ownerToken,
      body: {
        fileName: "stok.csv",
        mode: "update",
        rows: [
          {
            shop: "Kyy",
            sku: "IMP-001",
            name: "BATERAI REDMI NOTE 10 BN59",
            category: "Baterai",
            phoneBrands: "Xiaomi / Redmi",
            partBrand: "ORI",
            stockQty: 3,
            lowStockThreshold: 1,
            safeStockThreshold: 2,
            costPrice: 65000,
            sellPrice: 0,
          },
        ],
      },
    },
  );
  assert.equal(importCommit.status, 201);
  assert.equal((importCommit.body as { data: { createdCount: number } }).data.createdCount, 1);

  const importSkip = await api<{ createdCount: number; skippedCount: number }>("/api/spareparts/import/commit", {
    method: "POST",
    token: ownerToken,
    body: {
      fileName: "stok.csv",
      mode: "skip",
      rows: [
        {
          shop: "Kyy",
          sku: "IMP-001",
          name: "BATERAI REDMI NOTE 10 BN59",
          category: "Baterai",
          phoneBrands: "Xiaomi / Redmi",
          partBrand: "ORI",
          stockQty: 5,
          lowStockThreshold: 1,
          safeStockThreshold: 2,
          costPrice: 65000,
          sellPrice: 120000,
        },
      ],
    },
  });
  assert.equal(importSkip.status, 201);
  assert.equal((importSkip.body as { data: { skippedCount: number } }).data.skippedCount, 1);

  const compatSet = await api<{ modelIds: string[] }>(`/api/spareparts/${partId}/compatibility`, {
    method: "POST",
    token: ownerToken,
    body: { modelIds: ["model-samsung-galaxy-a12"] },
  });
  assert.equal(compatSet.status, 200);
  const compatParts = await api<{ id: string }[]>("/api/phone-models/model-samsung-galaxy-a12/spareparts", {
    token: ownerToken,
  });
  assert.equal(compatParts.status, 200);
  assert.ok((compatParts.body as { data: { id: string }[] }).data.some((p) => p.id === partId));

  const todayIso = new Date(Date.now() - 3600_000).toISOString();
  const movFiltered = await api<unknown[]>(
    `/api/spareparts/${partId}/movements?type=in&from=${encodeURIComponent(todayIso)}`,
    { token: ownerToken },
  );
  assert.equal(movFiltered.status, 200);
  assert.ok((movFiltered.body as { data: unknown[] }).data.length >= 1);

  const svcCreate = await api<{ id: string }>("/api/services", {
    method: "POST",
    token: ownerToken,
    body: { name: "Ganti Konektor Cas", defaultPrice: 85000, estimatedMinutes: 45 },
  });
  assert.equal(svcCreate.status, 201);
  const svcId = (svcCreate.body as { data: { id: string } }).data.id;
  const svcPatch = await api(`/api/services/${svcId}`, {
    method: "PATCH",
    token: ownerToken,
    body: { defaultPrice: 95000 },
  });
  assert.equal(svcPatch.status, 200);
  const svcDel = await api(`/api/services/${svcId}`, { method: "DELETE", token: ownerToken });
  assert.equal(svcDel.status, 200);

  const custCreate = await api<{ id: string }>("/api/customers", {
    method: "POST",
    token: ownerToken,
    body: { name: "Rina Servis", phoneNumber: "081900001122", note: "Langganan" },
  });
  assert.equal(custCreate.status, 201);
  const custId = (custCreate.body as { data: { id: string } }).data.id;
  const custPatch = await api(`/api/customers/${custId}`, {
    method: "PATCH",
    token: ownerToken,
    body: { note: "Langganan VIP" },
  });
  assert.equal(custPatch.status, 200);
  const custTx = await api<unknown[]>(`/api/customers/${custId}/transactions`, { token: ownerToken });
  assert.equal(custTx.status, 200);

  const settingsPatch = await api("/api/settings", {
    method: "PATCH",
    token: ownerToken,
    body: {
      shopName: "Kyy Service Center",
      shopAddress: "Jl. Merdeka 10",
      shopPhone: "08123450000",
      receiptFooter: "Garansi servis 7 hari.",
      lowStockReminder: true,
    },
  });
  assert.equal(settingsPatch.status, 200);

  const profitRep = await api<{ grossProfit: number }>("/api/reports/profit?period=30d", { token: ownerToken });
  assert.equal(profitRep.status, 200);
  const stockRep = await api<{ summary: { item_count: number }; slowMoving: unknown[] }>(
    "/api/reports/stock?period=30d",
    { token: ownerToken },
  );
  assert.equal(stockRep.status, 200);
  assert.ok((stockRep.body as { data: { summary: { item_count: number } } }).data.summary.item_count >= 2);

  const newModel = await api<{ id: string }>("/api/phone-models", {
    method: "POST",
    token: ownerToken,
    body: {
      brand: "Samsung",
      modelName: "Galaxy A99 Uji",
      codes: [{ code: "SM-A999U" }],
      cameraCount: 3,
      cameraLayout: "3-vertikal",
      cameraShape: "pil",
      cameraPosition: "kiri_atas",
      cameraModuleWidthRatio: 0.18,
      flashPosition: "samping_kanan",
      hasBackFingerprintSensor: false,
      fingerprintPosition: "tidak_ada",
    },
  });
  assert.equal(newModel.status, 201);
  const newLookup = await api<{ codeMatch: string; candidates: { modelName: string }[] }>(
    "/api/scans/lookup-code?code=SM-A999U",
    { token: ownerToken },
  );
  assert.equal(newLookup.status, 200);
  assert.equal((newLookup.body as { data: { codeMatch: string } }).data.codeMatch, "exact");
  assert.equal((newLookup.body as { data: { candidates: { modelName: string }[] } }).data.candidates[0].modelName, "Galaxy A99 Uji");

  const scanHistory = await api<unknown[]>("/api/scans/history", { token: ownerToken });
  assert.equal(scanHistory.status, 200);
  assert.ok((scanHistory.body as { data: unknown[] }).data.length >= 1);

  // Test profile username change & password change session revocation
  const profChange = await api<{ reauthenticationRequired: boolean }>("/api/auth/profile", {
    method: "PATCH",
    token: ownerToken,
    body: { name: "Kyy Owner Updated", username: "kyy_renamed", phone: "081200001111" },
  });
  assert.equal(profChange.status, 200);
  assert.equal((profChange.body as { data: { reauthenticationRequired: boolean } }).data.reauthenticationRequired, true);
  const revokedAfterRename = await api("/api/auth/session", { token: ownerToken });
  assert.equal(revokedAfterRename.status, 401);

  const relogin = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: { username: "kyy_renamed", password: "Password123!" },
  });
  assert.equal(relogin.status, 200);
  const renamedToken = (relogin.body as { data: { token: string } }).data.token;

  const pwChange = await api<{ reauthenticationRequired: boolean }>("/api/auth/change-password", {
    method: "POST",
    token: renamedToken,
    body: { currentPassword: "Password123!", newPassword: "NewPassword456!" },
  });
  assert.equal(pwChange.status, 200);
  assert.equal((pwChange.body as { data: { reauthenticationRequired: boolean } }).data.reauthenticationRequired, true);

  const loginOldPw = await api("/api/auth/login", {
    method: "POST",
    body: { username: "kyy_renamed", password: "Password123!" },
  });
  assert.equal(loginOldPw.status, 401);

  const loginNewPw = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: { username: "kyy_renamed", password: "NewPassword456!" },
  });
  assert.equal(loginNewPw.status, 200);
  const finalToken = (loginNewPw.body as { data: { token: string } }).data.token;

  // Deleting an account that already owns scans, stock movements, and transactions must succeed cleanly.
  const delOwner = await api<{ deleted: boolean }>("/api/auth/account", {
    method: "DELETE",
    token: finalToken,
    body: { password: "NewPassword456!" },
  });
  assert.equal(delOwner.status, 200);
  assert.equal((delOwner.body as { data: { deleted: boolean } }).data.deleted, true);

  // Shared AI camera database across all accounts, survival after account deletion, and per-model 10-photo cap.
  const accA = await api<{ token: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Teknisi A", username: "akun_shared_a", password: "Password123!" },
  });
  assert.equal(accA.status, 201);
  const tokenA = (accA.body as { data: { token: string } }).data.token;

  const accB = await api<{ token: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Teknisi B", username: "akun_shared_b", password: "Password123!" },
  });
  assert.equal(accB.status, 201);
  const tokenB = (accB.body as { data: { token: string } }).data.token;

  // Also test a technician role account accessing the shared AI camera catalog & uploading photos.
  const techSharedCreate = await api<{ id: string }>("/api/technicians", {
    method: "POST",
    token: tokenA,
    body: { name: "Teknisi C", username: "tech_shared_c", password: "Password123!" },
  });
  assert.equal(techSharedCreate.status, 201);
  const techSharedLogin = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: { username: "tech_shared_c", password: "Password123!" },
  });
  assert.equal(techSharedLogin.status, 200);
  const tokenTech = (techSharedLogin.body as { data: { token: string } }).data.token;

  // Per-shop operational data isolation: Account A's stock/services/customers/technicians are visible to its own Technician C,
  // but completely isolated from separate Owner Account B (who starts empty and can even reuse the same SKU!).
  const partA = await api<{ id: string }>("/api/spareparts", {
    method: "POST",
    token: tokenA,
    body: {
      sku: "SKU-ISO-01",
      name: "LCD Khusus Toko A",
      category: "LCD",
      costPrice: 100000,
      sellPrice: 200000,
      stockQty: 4,
      lowStockThreshold: 1,
      safeStockThreshold: 2,
    },
  });
  assert.equal(partA.status, 201);
  const svcA = await api<{ id: string }>("/api/services", {
    method: "POST",
    token: tokenA,
    body: { name: "Servis Khusus Toko A", defaultPrice: 90000 },
  });
  assert.equal(svcA.status, 201);
  const custA = await api<{ id: string }>("/api/customers", {
    method: "POST",
    token: tokenA,
    body: { name: "Pelanggan Toko A", phoneNumber: "081999888777" },
  });
  assert.equal(custA.status, 201);

  const techCParts = await api<{ sku: string }[]>("/api/spareparts", { token: tokenTech });
  assert.equal((techCParts.body as { data: { sku: string }[] }).data.length, 1);
  assert.equal((techCParts.body as { data: { sku: string }[] }).data[0].sku, "SKU-ISO-01");

  const [bParts, bSvcs, bCusts, bTx, bTechs, bDash] = await Promise.all([
    api<unknown[]>("/api/spareparts", { token: tokenB }),
    api<unknown[]>("/api/services", { token: tokenB }),
    api<unknown[]>("/api/customers", { token: tokenB }),
    api<unknown[]>("/api/transactions", { token: tokenB }),
    api<unknown[]>("/api/technicians", { token: tokenB }),
    api<{ sales: number; transactions: number }>("/api/dashboard/summary?period=7d", { token: tokenB }),
  ]);
  assert.equal((bParts.body as { data: unknown[] }).data.length, 0, "Account B must not see Account A spareparts");
  assert.equal((bSvcs.body as { data: unknown[] }).data.length, 0, "Account B must not see Account A services");
  assert.equal((bCusts.body as { data: unknown[] }).data.length, 0, "Account B must not see Account A customers");
  assert.equal((bTx.body as { data: unknown[] }).data.length, 0, "Account B must not see Account A transactions");
  assert.equal((bTechs.body as { data: unknown[] }).data.length, 1, "Account B must only see its own shop accounts");
  assert.equal((bDash.body as { data: { sales: number } }).data.sales, 0);

  // Account B can independently create a sparepart with the exact same SKU without conflict.
  const partB = await api<{ id: string }>("/api/spareparts", {
    method: "POST",
    token: tokenB,
    body: {
      sku: "SKU-ISO-01",
      name: "LCD Khusus Toko B",
      category: "LCD",
      costPrice: 120000,
      sellPrice: 230000,
      stockQty: 2,
      lowStockThreshold: 1,
      safeStockThreshold: 2,
    },
  });
  assert.equal(partB.status, 201, `Shop B should be able to use SKU-ISO-01 independently: ${JSON.stringify(partB.body)}`);

  const capModelId = (newModel.body as { data: { id: string } }).data.id;

  // Pressing "Konfirmasi benar" automatically saves the scanned photo into the shared Cloudflare AI DB (photo #1),
  // and immediately improves recognition for every other account!
  const photo1Bytes = makeDistinctPng(101);
  const scanA1 = await api<{ scanLogId: string }>("/api/scans", {
    method: "POST",
    token: tokenA,
    body: { imageBase64: Buffer.from(photo1Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanA1.status, 201);
  const confirmA1 = await api<{
    photoSaved: boolean;
    photoDeduplicated: boolean;
    photoLimitReached: boolean;
    photoCount: number;
    maxPhotosPerModel: number;
    message: string;
  }>(`/api/scans/${(scanA1.body as { data: { scanLogId: string } }).data.scanLogId}/confirm`, {
    method: "POST",
    token: tokenA,
    body: { modelId: capModelId },
  });
  assert.equal(confirmA1.status, 200);
  const confirmA1Data = (confirmA1.body as {
    data: {
      photoSaved: boolean;
      photoDeduplicated: boolean;
      photoCount: number;
      maxPhotosPerModel: number;
      message: string;
    };
  }).data;
  assert.equal(confirmA1Data.photoSaved, true);
  assert.equal(confirmA1Data.photoDeduplicated, false);
  assert.equal(confirmA1Data.photoCount, 1);
  assert.equal(confirmA1Data.maxPhotosPerModel, 10);
  assert.ok(confirmA1Data.message.includes("otomatis disimpan"));

  // Account B immediately matches Account A's confirmed photo from the shared AI DB,
  // and re-uploading the exact same photo deduplicates cleanly without consuming another slot.
  const scanBMatchesA1 = await api<{ reused: boolean; candidates: { id: string; score: number }[] }>("/api/scans", {
    method: "POST",
    token: tokenB,
    body: { imageBase64: Buffer.from(photo1Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanBMatchesA1.status, 200);
  assert.equal((scanBMatchesA1.body as { data: { reused: boolean } }).data.reused, true);
  assert.equal((scanBMatchesA1.body as { data: { candidates: { id: string }[] } }).data.candidates[0].id, capModelId);

  const up1Dup = await api<{ deduplicated: boolean; photoCount: number }>(`/api/phone-models/${capModelId}/photos`, {
    method: "POST",
    token: tokenB,
    body: { imageBase64: Buffer.from(photo1Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(up1Dup.status, 200);
  assert.equal((up1Dup.body as { data: { deduplicated: boolean } }).data.deduplicated, true);
  assert.equal((up1Dup.body as { data: { photoCount: number } }).data.photoCount, 1);

  // Account B uploads photo #2 directly; Account A immediately recognizes photo #2 via AI scan!
  const photo2Bytes = makeDistinctPng(102);
  const up2 = await api<{ id: string; imageUrl: string; photoCount: number }>(`/api/phone-models/${capModelId}/photos`, {
    method: "POST",
    token: tokenB,
    body: { imageBase64: Buffer.from(photo2Bytes).toString("base64"), mimeType: "image/png", caption: "Foto 2 oleh B" },
  });
  assert.equal(up2.status, 201);
  assert.equal((up2.body as { data: { photoCount: number } }).data.photoCount, 2);
  const photo2Id = (up2.body as { data: { id: string } }).data.id;
  const photo2Url = (up2.body as { data: { imageUrl: string } }).data.imageUrl;

  // Account B also performs a scan + correction with photo #3; merges into the same shared DB (photoCount -> 3).
  const photo3Bytes = makeDistinctPng(103);
  const scanB = await api<{ scanLogId: string }>("/api/scans", {
    method: "POST",
    token: tokenB,
    body: { imageBase64: Buffer.from(photo3Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanB.status, 201);
  const scanBId = (scanB.body as { data: { scanLogId: string } }).data.scanLogId;
  const corrB = await api<{ photoSaved: boolean; photoCount: number; maxPhotosPerModel: number }>(`/api/scans/${scanBId}/correction`, {
    method: "POST",
    token: tokenB,
    body: { correctModelId: capModelId },
  });
  assert.equal(corrB.status, 200);
  assert.equal((corrB.body as { data: { photoSaved: boolean } }).data.photoSaved, true);
  assert.equal((corrB.body as { data: { photoCount: number } }).data.photoCount, 3);

  // Technician account C uploads photo #4 -> merges into same model (photoCount -> 4).
  const photo4Bytes = makeDistinctPng(104);
  const up4 = await api<{ photoCount: number }>(`/api/phone-models/${capModelId}/photos`, {
    method: "POST",
    token: tokenTech,
    body: { imageBase64: Buffer.from(photo4Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(up4.status, 201);
  assert.equal((up4.body as { data: { photoCount: number } }).data.photoCount, 4);

  // Now DELETE Account B permanently!
  const delB = await api<{ deleted: boolean }>("/api/auth/account", {
    method: "DELETE",
    token: tokenB,
    body: { password: "Password123!" },
  });
  assert.equal(delB.status, 200);

  // After Account B is deleted, Account A & Technician C MUST still see all 4 photos, download photo #2 from R2,
  // AND instantly recognize BOTH photo #2 (uploaded directly by B) and photo #3 (corrected by B)!
  const detailAfterDelB = await api<{ photoCount: number; maxPhotosPerModel: number; remainingPhotoSlots: number }>(
    `/api/phone-models/${capModelId}`,
    { token: tokenA },
  );
  assert.equal(detailAfterDelB.status, 200);
  assert.equal((detailAfterDelB.body as { data: { photoCount: number } }).data.photoCount, 4);
  assert.equal((detailAfterDelB.body as { data: { remainingPhotoSlots: number } }).data.remainingPhotoSlots, 6);

  const photo2Fetch = await fetch(`${baseUrl}${photo2Url}`);
  assert.equal(photo2Fetch.status, 200, "R2 photo uploaded by deleted account must remain readable");

  const scanAUsingPhoto2 = await api<{ reused: boolean; candidates: { id: string; score: number }[] }>("/api/scans", {
    method: "POST",
    token: tokenA,
    body: { imageBase64: Buffer.from(photo2Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanAUsingPhoto2.status, 200);
  assert.equal((scanAUsingPhoto2.body as { data: { reused: boolean } }).data.reused, true);
  assert.equal((scanAUsingPhoto2.body as { data: { candidates: { id: string }[] } }).data.candidates[0].id, capModelId);

  const scanTechUsingPhoto3 = await api<{ reused: boolean; candidates: { id: string; score: number }[] }>("/api/scans", {
    method: "POST",
    token: tokenTech,
    body: { imageBase64: Buffer.from(photo3Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanTechUsingPhoto3.status, 200);
  assert.equal((scanTechUsingPhoto3.body as { data: { reused: boolean } }).data.reused, true);
  assert.equal((scanTechUsingPhoto3.body as { data: { candidates: { id: string }[] } }).data.candidates[0].id, capModelId);

  // Fill remaining 6 photo slots (photos #5..#10) up to MAX_PHOTOS_PER_MODEL = 10.
  for (let i = 5; i <= 10; i++) {
    const up = await api<{ photoCount: number }>(`/api/phone-models/${capModelId}/photos`, {
      method: "POST",
      token: i % 2 === 0 ? tokenTech : tokenA,
      body: { imageBase64: Buffer.from(makeDistinctPng(100 + i)).toString("base64"), mimeType: "image/png" },
    });
    assert.equal(up.status, 201, `Upload #${i} failed: ${JSON.stringify(up.body)}`);
    assert.equal((up.body as { data: { photoCount: number } }).data.photoCount, i);
  }

  // Photo #11 via manual upload must be rejected with 409 PHOTO_LIMIT_REACHED!
  const up11 = await api(`/api/phone-models/${capModelId}/photos`, {
    method: "POST",
    token: tokenA,
    body: { imageBase64: Buffer.from(makeDistinctPng(111)).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(up11.status, 409);
  assert.equal((up11.body as { error: { code: string } }).error.code, "PHOTO_LIMIT_REACHED");

  // Confirming a scan with photo #12 when quota is full must still succeed without exceeding 10 photos!
  const scanOverCap = await api<{ scanLogId: string }>("/api/scans", {
    method: "POST",
    token: tokenA,
    body: { imageBase64: Buffer.from(makeDistinctPng(112)).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scanOverCap.status, 201);
  const confirmOverCap = await api<{ photoSaved: boolean; photoLimitReached: boolean; photoCount: number; maxPhotosPerModel: number }>(
    `/api/scans/${(scanOverCap.body as { data: { scanLogId: string } }).data.scanLogId}/confirm`,
    { method: "POST", token: tokenA, body: { modelId: capModelId } },
  );
  assert.equal(confirmOverCap.status, 200);
  assert.equal((confirmOverCap.body as { data: { photoSaved: boolean } }).data.photoSaved, false);
  assert.equal((confirmOverCap.body as { data: { photoLimitReached: boolean } }).data.photoLimitReached, true);
  assert.equal((confirmOverCap.body as { data: { photoCount: number } }).data.photoCount, 10);

  // Deleting 1 photo frees a slot cleanly, allowing a new photo to be saved (10/10).
  const delPhoto = await api<{ deleted: boolean; photoCount: number }>(
    `/api/phone-models/${capModelId}/photos/${photo2Id}`,
    { method: "DELETE", token: tokenA },
  );
  assert.equal(delPhoto.status, 200);
  assert.equal((delPhoto.body as { data: { photoCount: number } }).data.photoCount, 9);

  const upReplacement = await api<{ photoCount: number }>(`/api/phone-models/${capModelId}/photos`, {
    method: "POST",
    token: tokenA,
    body: { imageBase64: Buffer.from(makeDistinctPng(113)).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(upReplacement.status, 201);
  assert.equal((upReplacement.body as { data: { photoCount: number } }).data.photoCount, 10);

  // Even if ALL users are deleted and a brand new account signs up later, shared AI camera data still survives!
  const delTech = await api<{ deleted: boolean }>("/api/auth/account", {
    method: "DELETE",
    token: tokenTech,
    body: { password: "Password123!" },
  });
  assert.equal(delTech.status, 200);
  const delA = await api<{ deleted: boolean }>("/api/auth/account", {
    method: "DELETE",
    token: tokenA,
    body: { password: "Password123!" },
  });
  assert.equal(delA.status, 200);

  const accFresh = await api<{ token: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Pemilik Baru", username: "akun_fresh_d", password: "Password123!" },
  });
  assert.equal(accFresh.status, 201);
  const tokenFresh = (accFresh.body as { data: { token: string } }).data.token;

  const freshSummary = await api<{ totalReferencePhotos: number; maxPhotosPerModel: number; correctionCount: number }>(
    "/api/scans/learning-summary",
    { token: tokenFresh },
  );
  assert.equal(freshSummary.status, 200);
  assert.ok((freshSummary.body as { data: { totalReferencePhotos: number } }).data.totalReferencePhotos >= 10);
  assert.equal((freshSummary.body as { data: { maxPhotosPerModel: number } }).data.maxPhotosPerModel, 10);
  assert.ok((freshSummary.body as { data: { correctionCount: number } }).data.correctionCount >= 2);

  const freshScanPhoto3 = await api<{ reused: boolean; candidates: { id: string }[] }>("/api/scans", {
    method: "POST",
    token: tokenFresh,
    body: { imageBase64: Buffer.from(photo3Bytes).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(freshScanPhoto3.status, 200);
  assert.equal((freshScanPhoto3.body as { data: { reused: boolean } }).data.reused, true);
  assert.equal((freshScanPhoto3.body as { data: { candidates: { id: string }[] } }).data.candidates[0].id, capModelId);
});

test("security hardening: headers, file IDOR block, magic-byte upload guard, and login rate limiting", async () => {
  const health = await api<Record<string, unknown>>("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("x-frame-options"), "DENY");
  assert.equal(health.headers.get("x-content-type-options"), "nosniff");
  assert.equal(health.headers.get("referrer-policy"), "no-referrer");
  assert.ok(health.headers.get("strict-transport-security"));
  assert.equal("geminiKeyCount" in ((health.body as { data: Record<string, unknown> }).data ?? {}), false);

  const shopOne = await api<{ token: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Sec Shop 1", username: "sec_shop_one", password: "Password123!" },
  });
  assert.equal(shopOne.status, 201);
  const token1 = (shopOne.body as { data: { token: string } }).data.token;

  const shopTwo = await api<{ token: string }>("/api/auth/register", {
    method: "POST",
    body: { name: "Sec Shop 2", username: "sec_shop_two", password: "Password123!" },
  });
  assert.equal(shopTwo.status, 201);
  const token2 = (shopTwo.body as { data: { token: string } }).data.token;

  // Reject disguised HTML payload pretending to be JPEG.
  const fakeImg = Buffer.from("<html><script>alert(1)</script></html>").toString("base64");
  const badAvatar = await api("/api/profile/photo", {
    method: "POST",
    token: token1,
    body: { imageBase64: fakeImg, mimeType: "image/jpeg" },
  });
  assert.equal(badAvatar.status, 415);

  // Upload real PNG avatar for Shop 1, then verify Shop 2 gets 403 on BOTH raw file and signed-url endpoints.
  const goodAvatar = await api<{ avatarKey: string }>("/api/profile/photo", {
    method: "POST",
    token: token1,
    body: { imageBase64: Buffer.from(TINY_PNG).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(goodAvatar.status, 200);
  const avatarKey = (goodAvatar.body as { data: { avatarKey: string } }).data.avatarKey;

  const ownFile = await api(`/api/files/${avatarKey}`, { token: token1 });
  assert.equal(ownFile.status, 200);
  assert.equal(ownFile.headers.get("content-security-policy"), "default-src 'none'; sandbox");

  const crossTenantFile = await api(`/api/files/${avatarKey}`, { token: token2 });
  assert.equal(crossTenantFile.status, 403);

  const crossTenantSigned = await api(`/api/files/${avatarKey}/signed-url`, { token: token2 });
  assert.equal(crossTenantSigned.status, 403);

  // Login brute-force rate limit triggers 429 after 15 failed attempts on same IP+username.
  for (let i = 0; i < 15; i++) {
    const attempt = await api("/api/auth/login", {
      method: "POST",
      body: { username: "sec_shop_one", password: "WrongPassword!" },
    });
    assert.equal(attempt.status, 401);
  }
  const blocked = await api("/api/auth/login", {
    method: "POST",
    body: { username: "sec_shop_one", password: "WrongPassword!" },
  });
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers.get("retry-after"));

  // Cross-shop scanLogId IDOR guard on POST /api/transactions.
  const scan1 = await api<{ scanLogId: string }>("/api/scans", {
    method: "POST",
    token: token1,
    body: { imageBase64: Buffer.from(makeDistinctPng(201)).toString("base64"), mimeType: "image/png" },
  });
  assert.equal(scan1.status, 201);
  const scan1Id = (scan1.body as { data: { scanLogId: string } }).data.scanLogId;

  const svc2 = await api<{ id: string }>("/api/services", {
    method: "POST",
    token: token2,
    body: { name: "Cek Mesin", defaultPrice: 50000 },
  });
  assert.equal(svc2.status, 201);
  const svc2Id = (svc2.body as { data: { id: string } }).data.id;

  const crossShopTx = await api("/api/transactions", {
    method: "POST",
    token: token2,
    body: {
      clientUuid: "11111111-1111-4111-8111-111111111111",
      scanLogId: scan1Id,
      items: [{ itemType: "service", serviceCatalogId: svc2Id, qty: 1 }],
    },
  });
  assert.equal(crossShopTx.status, 404);

  // Seeded catalog code hijack guard: correcting a scan with official code CPH2269 must NEVER reassign CPH2269 away from OPPO A16.
  const hijackCorrection = await api(`/api/scans/${scan1Id}/correction`, {
    method: "POST",
    token: token1,
    body: { correctModelId: "model-oppo-a54", correctCode: "CPH2269" },
  });
  assert.equal(hijackCorrection.status, 200);
  const lookupCph = await api<{ candidates: { id: string }[] }>("/api/scans/lookup-code?code=CPH2269", { token: token1 });
  assert.equal(lookupCph.status, 200);
  assert.equal((lookupCph.body as { data: { candidates: { id: string }[] } }).data.candidates[0]?.id, "model-oppo-a16");

  // Non-owner technician cannot mutate shared catalog or trigger catalog refresh (403).
  const techSec = await api("/api/technicians", {
    method: "POST",
    token: token2,
    body: { name: "Tech Sec", username: "sec_tech_two", password: "Password123!" },
  });
  assert.equal(techSec.status, 201);
  const techSecLogin = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: { username: "sec_tech_two", password: "Password123!" },
  });
  assert.equal(techSecLogin.status, 200);
  const techSecToken = (techSecLogin.body as { data: { token: string } }).data.token;

  const techPatchModel = await api("/api/phone-models/model-oppo-a16", {
    method: "PATCH",
    token: techSecToken,
    body: { notes: "Unauthorized edit" },
  });
  assert.equal(techPatchModel.status, 403);

  const techRefreshCatalog = await api("/api/phone-models/refresh-catalog", {
    method: "POST",
    token: techSecToken,
  });
  assert.equal(techRefreshCatalog.status, 403);

  // Import row-count DoS cap (> 2500 rows returns 422 TOO_MANY_ROWS).
  const oversizedCsv = [
    "SKU,Nama,Kategori,Stok,Modal,Jual",
    ...Array.from({ length: 2505 }, (_, i) => `ROW-${i},LCD TEST ${i},LCD,1,50000,100000`),
  ].join("\n");
  const oversizedForm = new FormData();
  oversizedForm.append("file", new File([oversizedCsv], "big.csv", { type: "text/csv" }));
  const oversizedRes = await api("/api/spareparts/import/preview", {
    method: "POST",
    token: token2,
    form: oversizedForm,
  });
  assert.equal(oversizedRes.status, 422);

  // Password change brute-force rate limit triggers 429 after 10 failed attempts.
  for (let i = 0; i < 10; i++) {
    const badPw = await api("/api/auth/change-password", {
      method: "POST",
      token: techSecToken,
      body: { currentPassword: "WrongPassword!", newPassword: "NewPassword123!" },
    });
    assert.equal(badPw.status, 422);
  }
  const blockedPw = await api("/api/auth/change-password", {
    method: "POST",
    token: techSecToken,
    body: { currentPassword: "WrongPassword!", newPassword: "NewPassword123!" },
  });
  assert.equal(blockedPw.status, 429);
});
