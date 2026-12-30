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
  // 1. Health & bootstrap status before first owner
  const health = await api<{ status: string; service: string }>("/api/health");
  assert.equal(health.status, 200);
  assert.equal((health.body as { data: { service: string } }).data.service, "logix-api");

  const statusBefore = await api<{ hasOwner: boolean }>("/api/auth/status");
  assert.equal(statusBefore.status, 200);
  assert.equal((statusBefore.body as { data: { hasOwner: boolean } }).data.hasOwner, false);

  // 2. Register with username (no email needed); creating a second new account must also succeed; duplicate username -> 409
  const reg = await api<{ token: string; user: { id: string; username: string; role: string } }>("/api/auth/register", {
    method: "POST",
    body: { name: "Kyy Owner", username: "kyy_owner", password: "Password123!", phone: "081200001111" },
  });
  assert.equal(reg.status, 201);
  const ownerToken = (reg.body as { data: { token: string } }).data.token;
  assert.ok(ownerToken);
  assert.equal((reg.body as { data: { user: { username: string } } }).data.user.username, "kyy_owner");

  const regDup = await api("/api/auth/register", {
    method: "POST",
    body: { name: "Duplicate", username: "KYY_OWNER", password: "Password123!" },
  });
  assert.equal(regDup.status, 409);

  // Open account creation: creating a second independent user account must work!
  const regSecond = await api<{ token: string; user: { id: string; username: string } }>("/api/auth/register", {
    method: "POST",
    body: { name: "Akun Baru", username: "akun_baru", password: "Password123!" },
  });
  assert.equal(regSecond.status, 201);
  const secondToken = (regSecond.body as { data: { token: string } }).data.token;
  assert.ok(secondToken);

  // Delete account requires correct password, then cleanly deletes the user & invalidates session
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

  // 3. Security checks: unauthenticated & untrusted origin
  const unauth = await api("/api/spareparts");
  assert.equal(unauth.status, 401);

  const badOrigin = await api("/api/customers", {
    method: "POST",
    token: ownerToken,
    originHeader: "https://evil.example",
    body: { name: "Bad Origin" },
  });
  assert.equal(badOrigin.status, 403);

  // 4. Technician creation with username, duplicate username 409, RBAC enforcement, deactivation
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

  // 5. Profile photo upload to R2 + temporary signed URL access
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

  // 6. Seeded Indonesian phone catalog (200+ models) & idempotent refresh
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

  // 7. Sparepart creation, last-unit stock-out (critical trigger regression test!), and negative-stock guard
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

  // Selling/removing the LAST 1 unit must succeed!
  const outLast = await api<{ stockQty: number; stockStatus: string }>("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "out", qty: 1, reason: "Rusak tes" },
  });
  assert.equal(outLast.status, 201, `Expected last-unit stock-out to succeed, got ${JSON.stringify(outLast.body)}`);
  assert.equal((outLast.body as { data: { stockQty: number } }).data.stockQty, 0);
  assert.equal((outLast.body as { data: { stockStatus: string } }).data.stockStatus, "habis");

  // Stock-out when stock is 0 must fail with 409
  const outEmpty = await api("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "out", qty: 1, reason: "Harus gagal" },
  });
  assert.equal(outEmpty.status, 409);

  // Restock 1 unit back so we can test selling last unit via cashier transaction
  const restock = await api<{ stockQty: number }>("/api/stock/movements", {
    method: "POST",
    token: ownerToken,
    body: { sparepartId: partId, movementType: "in", qty: 1, unitCost: 110000, supplier: "Distributor Jaya" },
  });
  assert.equal(restock.status, 201);
  assert.equal((restock.body as { data: { stockQty: number } }).data.stockQty, 1);

  // 8. Smart compatibility extraction + CSV import preview & commit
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

  // 9. Cashier transaction: unpaid -> idempotent retry -> pay -> cancel (stock returns!)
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
        { itemType: "service", serviceCatalogId: "svc-lcd", qty: 1 },
      ],
    },
  });
  assert.equal(txCreate.status, 201, `Transaction create failed: ${JSON.stringify(txCreate.body)}`);
  const tx = (txCreate.body as { data: { id: string; status: string; total: number } }).data;
  assert.equal(tx.status, "unpaid");
  assert.equal(tx.total, 250000 + 150000 - 20000);

  // Idempotent retry with same clientUuid must NOT fail or double-deduct stock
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

  // Pay unpaid transaction
  const txPay = await api<{ status: string; change_amount: number }>(`/api/transactions/${tx.id}/pay`, {
    method: "POST",
    token: ownerToken,
    body: { paymentMethod: "cash", paidAmount: 400000 },
  });
  assert.equal(txPay.status, 200);
  assert.equal((txPay.body as { data: { status: string; change_amount: number } }).data.status, "paid");
  assert.equal((txPay.body as { data: { change_amount: number } }).data.change_amount, 20000);

  // Dashboard summary & profit report must reflect net_revenue - parts_cost (discount subtracted!)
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

  // Cancel transaction -> stock returns to 1!
  const txCancel = await api(`/api/transactions/${tx.id}/cancel`, {
    method: "POST",
    token: ownerToken,
    body: { reason: "Pelanggan batal" },
  });
  assert.equal(txCancel.status, 200);
  const partAfterCancel = await api<{ stockQty: number }>(`/api/spareparts/${partId}`, { token: ownerToken });
  assert.equal((partAfterCancel.body as { data: { stockQty: number } }).data.stockQty, 1);

  // 10. Scanner code lookup + photo scan + correction learning + learning summary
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

  // JSON base64 multi-photo scan upload with brandHint, modelHint & extraImages (camera close-up + frame/port!)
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

  // JSON base64 scan with brandHint only (no modelHint) must return brand-scoped candidates & questions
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

  // 11. CSV exports (verify raw UTF-8 BOM bytes + header content)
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
});
