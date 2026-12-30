import { ApiError, apiFetch } from "@/lib/api/client";
import type { AuthUser } from "@/lib/auth-client";
import type {
  CompatibilityExtractEntry,
  CreateTransactionInput,
  CustomerDto,
  DashboardSummaryDto,
  ImportPreviewDto,
  LearningSummaryDto,
  PhoneModelDetailDto,
  PhoneModelListItem,
  ProfitReportDto,
  ScanHistoryItemDto,
  ScanResultDto,
  ServiceCatalogDto,
  ShopSettingsDto,
  SparepartDetailDto,
  SparepartDto,
  StockMovementDto,
  StockReportDto,
  TechnicianDto,
  TransactionDetailDto,
  TransactionListItem,
} from "./types";

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunkSize = 12_288;
  for (let start = 0; start < bytes.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, bytes.length);
    let chunk = "";
    for (let i = start; i < end; i += 3) {
      const a = bytes[i];
      const hasB = i + 1 < end;
      const hasC = i + 2 < end;
      const b = hasB ? bytes[i + 1] : 0;
      const c = hasC ? bytes[i + 2] : 0;
      const triplet = (a << 16) | (b << 8) | c;
      chunk +=
        BASE64_ALPHABET[(triplet >> 18) & 63] +
        BASE64_ALPHABET[(triplet >> 12) & 63] +
        (hasB ? BASE64_ALPHABET[(triplet >> 6) & 63] : "=") +
        (hasC ? BASE64_ALPHABET[triplet & 63] : "=");
    }
    parts.push(chunk);
  }
  return parts.join("");
}

function guessMimeType(nameOrUri: string, mimeType?: string | null, fallback = "application/octet-stream") {
  if (mimeType && mimeType.trim()) return mimeType.trim();
  const lower = nameOrUri.toLowerCase();
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return fallback;
}

// Expo SDK 58 replaces fetch with expo/fetch, which rejects React Native { uri } FormData parts;
// read local file bytes directly and transmit as base64 JSON instead.
async function readLocalFileBase64(file: {
  uri: string;
  base64?: string | null;
  file?: Blob | null;
}): Promise<string> {
  if (file.base64) return file.base64;
  if (file.file && typeof file.file.arrayBuffer === "function") {
    return uint8ArrayToBase64(new Uint8Array(await file.file.arrayBuffer()));
  }
  let response: Response;
  try {
    response = await fetch(file.uri);
  } catch {
    throw new ApiError(422, "FILE_READ_FAILED", "File tidak dapat dibaca dari perangkat. Pilih ulang file lalu coba lagi.");
  }
  if (!response.ok) {
    throw new ApiError(422, "FILE_READ_FAILED", "File tidak dapat dibaca dari perangkat. Pilih ulang file lalu coba lagi.");
  }
  const buffer = await response.arrayBuffer();
  return uint8ArrayToBase64(new Uint8Array(buffer));
}

export const logixApi = {
  dashboardSummary(period: "7d" | "30d" | "month") {
    return apiFetch<{ data: DashboardSummaryDto }>("/api/dashboard/summary", { query: { period } }).then((r) => r.data);
  },
  profitReport(period: "7d" | "30d" | "month") {
    return apiFetch<{ data: ProfitReportDto }>("/api/reports/profit", { query: { period } }).then((r) => r.data);
  },
  stockReport(period: "7d" | "30d" | "month") {
    return apiFetch<{ data: StockReportDto }>("/api/reports/stock", { query: { period } }).then((r) => r.data);
  },
  exportCsv(type: "spareparts" | "transactions" | "movements" | "profit", period: "7d" | "30d" | "month" = "30d") {
    return apiFetch<string>("/api/reports/export", { query: { type, period }, responseType: "text" });
  },

  listSpareparts(params?: { q?: string; category?: string; brand?: string; status?: string; modelId?: string; limit?: number }) {
    return apiFetch<{ data: SparepartDto[]; meta: { total: number; hasMore: boolean } }>("/api/spareparts", {
      query: { limit: 200, ...params },
    });
  },
  getSparepart(id: string) {
    return apiFetch<{ data: SparepartDetailDto }>(`/api/spareparts/${encodeURIComponent(id)}`).then((r) => r.data);
  },
  createSparepart(body: {
    shop?: string | null;
    sku: string;
    name: string;
    category: string;
    phoneBrands?: string | null;
    partBrand?: string | null;
    costPrice: number;
    sellPrice: number;
    stockQty: number;
    lowStockThreshold: number;
    safeStockThreshold: number;
    shelfLocation?: string | null;
  }) {
    return apiFetch<{ data: SparepartDto }>("/api/spareparts", { method: "POST", body }).then((r) => r.data);
  },
  updateSparepart(id: string, body: Record<string, unknown>) {
    return apiFetch<{ data: SparepartDto }>(`/api/spareparts/${encodeURIComponent(id)}`, { method: "PATCH", body }).then((r) => r.data);
  },
  deleteSparepart(id: string) {
    return apiFetch<{ data: { id: string; archived: boolean } }>(`/api/spareparts/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => r.data);
  },
  listSparepartMovements(id: string, params?: { type?: string; from?: string; to?: string }) {
    return apiFetch<{ data: StockMovementDto[] }>(`/api/spareparts/${encodeURIComponent(id)}/movements`, { query: params }).then((r) => r.data);
  },
  createStockMovement(body: {
    sparepartId: string;
    movementType: "in" | "out" | "return" | "adjust";
    qty: number;
    unitCost?: number;
    updateCostPrice?: boolean;
    supplier?: string;
    reason?: string;
    note?: string;
  }) {
    return apiFetch<{ data: { id: string; sparepartId: string; stockQty: number; stockStatus: string } }>("/api/stock/movements", {
      method: "POST",
      body,
    }).then((r) => r.data);
  },
  async previewImport(file: {
    uri: string;
    name: string;
    mimeType?: string | null;
    base64?: string | null;
    file?: Blob | null;
  }) {
    const fileBase64 = await readLocalFileBase64(file);
    const mimeType = guessMimeType(file.name || file.uri, file.mimeType, "text/csv");
    return apiFetch<{ data: ImportPreviewDto }>("/api/spareparts/import/preview", {
      method: "POST",
      timeoutMs: 45_000,
      body: {
        fileName: file.name || "stok.csv",
        mimeType,
        fileBase64,
      },
    }).then((r) => r.data);
  },
  commitImport(body: { fileName: string; mode: "skip" | "update"; rows: unknown[] }) {
    return apiFetch<{ data: { batchId: string; totalRows: number; createdCount: number; updatedCount: number; skippedCount: number } }>(
      "/api/spareparts/import/commit",
      { method: "POST", body },
    ).then((r) => r.data);
  },
  extractCompatibility(body: { sparepartIds?: string[]; name?: string; phoneBrands?: string; allUnmapped?: boolean }) {
    return apiFetch<{ data: CompatibilityExtractEntry[] }>("/api/spareparts/extract-compatibility", { method: "POST", body }).then(
      (r) => r.data,
    );
  },
  setSparepartCompatibility(sparepartId: string, modelIds: string[], note?: string) {
    return apiFetch<{ data: { sparepartId: string; modelIds: string[] } }>(
      `/api/spareparts/${encodeURIComponent(sparepartId)}/compatibility`,
      { method: "POST", body: { modelIds, ...(note ? { note } : {}) } },
    ).then((r) => r.data);
  },
  batchCompatibility(entries: { sparepartId: string; modelIds: string[]; note?: string }[]) {
    return apiFetch<{ data: { processedParts: number; linksAttempted: number } }>("/api/spareparts/compatibility/batch", {
      method: "POST",
      body: { entries },
    }).then((r) => r.data);
  },

  listPhoneModels(params?: { q?: string; brand?: string; popularOnly?: string; limit?: number }) {
    return apiFetch<{ data: PhoneModelListItem[]; meta: { total: number } }>("/api/phone-models", {
      query: { limit: 300, ...params },
    });
  },
  getPhoneModel(id: string) {
    return apiFetch<{ data: PhoneModelDetailDto }>(`/api/phone-models/${encodeURIComponent(id)}`).then((r) => r.data);
  },
  getPhoneModelSpareparts(id: string) {
    return apiFetch<{ data: SparepartDto[] }>(`/api/phone-models/${encodeURIComponent(id)}/spareparts`).then((r) => r.data);
  },
  createPhoneModel(body: Record<string, unknown>) {
    return apiFetch<{ data: { id: string } }>("/api/phone-models", { method: "POST", body }).then((r) => r.data);
  },
  updatePhoneModel(id: string, body: Record<string, unknown>) {
    return apiFetch<{ data: { id: string } }>(`/api/phone-models/${encodeURIComponent(id)}`, { method: "PATCH", body }).then((r) => r.data);
  },
  async uploadPhoneModelPhoto(
    modelId: string,
    file: { uri: string; mimeType?: string | null; base64?: string | null },
    caption?: string,
    isPrimary?: boolean,
  ) {
    const imageBase64 = await readLocalFileBase64(file);
    return apiFetch<{
      data: {
        id: string;
        imageKey: string;
        imageUrl: string | null;
        deduplicated?: boolean;
        photoCount: number;
        maxPhotosPerModel: number;
      };
    }>(`/api/phone-models/${encodeURIComponent(modelId)}/photos`, {
      method: "POST",
      timeoutMs: 45_000,
      body: {
        imageBase64,
        mimeType: guessMimeType(file.uri, file.mimeType, "image/jpeg"),
        ...(caption ? { caption } : {}),
        ...(isPrimary ? { isPrimary } : {}),
      },
    }).then((r) => r.data);
  },
  deletePhoneModelPhoto(modelId: string, photoId: string) {
    return apiFetch<{ data: { id: string; deleted: boolean } }>(
      `/api/phone-models/${encodeURIComponent(modelId)}/photos/${encodeURIComponent(photoId)}`,
      { method: "DELETE" },
    ).then((r) => r.data);
  },
  refreshReferenceCatalog() {
    return apiFetch<{ data: { totalCatalog: number; addedModels: number; updatedModels: number; addedCodes: number } }>(
      "/api/phone-models/refresh-catalog",
      { method: "POST" },
    ).then((r) => r.data);
  },
  listServices() {
    return apiFetch<{ data: ServiceCatalogDto[] }>("/api/services").then((r) => r.data);
  },
  createService(body: { name: string; defaultPrice: number; estimatedMinutes?: number | null }) {
    return apiFetch<{ data: ServiceCatalogDto }>("/api/services", { method: "POST", body }).then((r) => r.data);
  },
  updateService(id: string, body: { name?: string; defaultPrice?: number; estimatedMinutes?: number | null }) {
    return apiFetch<{ data: ServiceCatalogDto }>(`/api/services/${encodeURIComponent(id)}`, { method: "PATCH", body }).then((r) => r.data);
  },
  deleteService(id: string) {
    return apiFetch<{ data: { id: string; archived: boolean } }>(`/api/services/${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => r.data);
  },

  listTransactions(params?: { q?: string; status?: string; from?: string; to?: string; limit?: number }) {
    return apiFetch<{ data: TransactionListItem[]; meta: { total: number } }>("/api/transactions", { query: { limit: 100, ...params } });
  },
  getTransaction(id: string) {
    return apiFetch<{ data: TransactionDetailDto }>(`/api/transactions/${encodeURIComponent(id)}`).then((r) => r.data);
  },
  createTransaction(body: CreateTransactionInput) {
    return apiFetch<{ data: TransactionDetailDto; duplicate?: boolean }>("/api/transactions", { method: "POST", body });
  },
  payTransaction(id: string, body: { paymentMethod: "cash" | "transfer" | "qris"; paidAmount: number }) {
    return apiFetch<{ data: TransactionDetailDto }>(`/api/transactions/${encodeURIComponent(id)}/pay`, { method: "POST", body }).then(
      (r) => r.data,
    );
  },
  cancelTransaction(id: string, reason?: string) {
    return apiFetch<{ data: { id: string; status: string } }>(`/api/transactions/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
      body: { ...(reason ? { reason } : {}) },
    }).then((r) => r.data);
  },
  listCustomers(q?: string) {
    return apiFetch<{ data: CustomerDto[] }>("/api/customers", { query: { q, limit: 100 } }).then((r) => r.data);
  },
  createCustomer(body: { name: string; phoneNumber?: string | null; note?: string | null }) {
    return apiFetch<{ data: CustomerDto }>("/api/customers", { method: "POST", body }).then((r) => r.data);
  },
  updateCustomer(id: string, body: { name?: string; phoneNumber?: string | null; note?: string | null }) {
    return apiFetch<{ data: CustomerDto }>(`/api/customers/${encodeURIComponent(id)}`, { method: "PATCH", body }).then((r) => r.data);
  },
  listCustomerTransactions(id: string) {
    return apiFetch<{
      data: {
        id: string;
        invoice_no: string;
        status: string;
        total: number;
        complaint: string | null;
        created_at: string;
        phone_brand: string | null;
        phone_model: string | null;
      }[];
    }>(`/api/customers/${encodeURIComponent(id)}/transactions`).then((r) => r.data);
  },

  async scanPhoto(
    file: { uri: string; mimeType?: string | null; base64?: string | null },
    options?: {
      brandHint?: string | null;
      modelHint?: string | null;
      extraImages?: {
        role: "camera_closeup" | "frame_ports";
        imageBase64: string;
        mimeType?: string;
      }[];
    },
  ) {
    const imageBase64 = await readLocalFileBase64(file);
    return apiFetch<{ data: ScanResultDto }>("/api/scans", {
      method: "POST",
      timeoutMs: 45_000,
      body: {
        imageBase64,
        mimeType: guessMimeType(file.uri, file.mimeType, "image/jpeg"),
        ...(options?.brandHint ? { brandHint: options.brandHint } : {}),
        ...(options?.modelHint ? { modelHint: options.modelHint } : {}),
        ...(options?.extraImages?.length ? { extraImages: options.extraImages } : {}),
      },
    }).then((r) => r.data);
  },
  lookupScanCode(code: string) {
    return apiFetch<{
      data: {
        code: string;
        codeMatch: "exact" | "partial" | "none";
        unregisteredCode: boolean;
        candidates: { id: string; brand: string; modelName: string; code: string; score: number }[];
        compatibleSpareparts: SparepartDto[];
      };
    }>("/api/scans/lookup-code", { query: { code } }).then((r) => r.data);
  },
  confirmScan(scanId: string, modelId: string) {
    return apiFetch<{
      data: {
        confirmedModelId: string;
        brand: string;
        modelName: string;
        photoSaved?: boolean;
        photoDeduplicated?: boolean;
        photoLimitReached?: boolean;
        photoCount?: number;
        maxPhotosPerModel?: number;
        message?: string;
        compatibleSpareparts: SparepartDto[];
      };
    }>(`/api/scans/${encodeURIComponent(scanId)}/confirm`, { method: "POST", body: { modelId } }).then((r) => r.data);
  },
  answerClarification(scanId: string, clarificationId: string, answer: string | null) {
    return apiFetch<{
      data: {
        candidates: { id: string; brand: string; modelName: string; code: string; score: number }[];
        decidedModelId: string | null;
        compatibleSpareparts: SparepartDto[];
      };
    }>(`/api/scans/${encodeURIComponent(scanId)}/clarifications/${encodeURIComponent(clarificationId)}`, {
      method: "POST",
      body: { answer },
    }).then((r) => r.data);
  },
  correctScan(scanId: string, correctModelId: string, correctCode?: string) {
    return apiFetch<{
      data: {
        scanLogId: string;
        correctModelId: string;
        brand: string;
        modelName: string;
        learned: boolean;
        photoSaved?: boolean;
        photoDeduplicated?: boolean;
        photoLimitReached?: boolean;
        photoCount?: number;
        maxPhotosPerModel?: number;
        message: string;
        compatibleSpareparts: SparepartDto[];
      };
    }>(`/api/scans/${encodeURIComponent(scanId)}/correction`, {
      method: "POST",
      body: { correctModelId, ...(correctCode ? { correctCode } : {}) },
    }).then((r) => r.data);
  },
  listScanHistory() {
    return apiFetch<{ data: ScanHistoryItemDto[] }>("/api/scans/history").then((r) => r.data);
  },
  learningSummary() {
    return apiFetch<{ data: LearningSummaryDto }>("/api/scans/learning-summary").then((r) => r.data);
  },

  updateProfile(body: { name: string; username?: string; phone?: string | null }) {
    return apiFetch<{ data: AuthUser & { reauthenticationRequired: boolean } }>("/api/auth/profile", {
      method: "PATCH",
      body,
    }).then((r) => r.data);
  },
  async uploadProfilePhoto(file: { uri: string; mimeType?: string | null; base64?: string | null }) {
    const imageBase64 = await readLocalFileBase64(file);
    return apiFetch<{ data: { avatarKey: string; avatarUrl: string | null } }>("/api/profile/photo", {
      method: "POST",
      timeoutMs: 30_000,
      body: {
        imageBase64,
        mimeType: guessMimeType(file.uri, file.mimeType, "image/jpeg"),
      },
    }).then((r) => r.data);
  },
  changePassword(body: { currentPassword: string; newPassword: string }) {
    return apiFetch<{ data: { reauthenticationRequired: boolean } }>("/api/auth/change-password", {
      method: "POST",
      body,
    }).then((r) => r.data);
  },
  getSettings() {
    return apiFetch<{ data: ShopSettingsDto }>("/api/settings").then((r) => r.data);
  },
  updateSettings(body: {
    shopName: string;
    shopAddress?: string | null;
    shopPhone?: string | null;
    receiptFooter?: string | null;
    lowStockReminder: boolean;
  }) {
    return apiFetch<{ data: unknown }>("/api/settings", { method: "PATCH", body }).then((r) => r.data);
  },
  listTechnicians() {
    return apiFetch<{ data: TechnicianDto[] }>("/api/technicians").then((r) => r.data);
  },
  createTechnician(body: { name: string; username: string; password: string; phone?: string }) {
    return apiFetch<{ data: TechnicianDto }>("/api/technicians", { method: "POST", body }).then((r) => r.data);
  },
  toggleTechnician(id: string, isActive: boolean) {
    return apiFetch<{ data: { id: string; isActive: boolean } }>(`/api/technicians/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { isActive },
    }).then((r) => r.data);
  },
};
