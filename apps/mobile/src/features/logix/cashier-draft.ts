import type { ScanResultDto, SparepartDto } from "./types";

// Holds transient cross-screen handoffs (e.g., scan result -> cashier cart) without stuffing large JSON into URL params.
export type CashierPrefill = {
  phoneModelId?: string;
  phoneBrand?: string;
  phoneModelName?: string;
  scanLogId?: string;
  spareparts?: { id: string; qty: number }[];
};

let pendingPrefill: CashierPrefill | null = null;
let lastScanResult: (ScanResultDto & { localPhotoUri?: string }) | null = null;

export function setCashierPrefill(prefill: CashierPrefill) {
  const existingParts = pendingPrefill?.spareparts ?? [];
  const nextParts = [...existingParts];
  for (const item of prefill.spareparts ?? []) {
    const found = nextParts.find((entry) => entry.id === item.id);
    if (found) found.qty += item.qty;
    else nextParts.push({ ...item });
  }
  pendingPrefill = {
    ...(pendingPrefill ?? {}),
    ...prefill,
    spareparts: nextParts,
  };
}

export function consumeCashierPrefill(): CashierPrefill | null {
  const value = pendingPrefill;
  pendingPrefill = null;
  return value;
}

export function setLastScanResult(result: (ScanResultDto & { localPhotoUri?: string }) | null) {
  lastScanResult = result;
}

export function getLastScanResult() {
  return lastScanResult;
}

export function makeSyntheticScanResult(model: {
  id: string;
  brand: string;
  modelName: string;
  code: string;
  compatibleSpareparts: SparepartDto[];
}): ScanResultDto {
  return {
    scanLogId: "",
    imageKey: "",
    imageUrl: null,
    detectedCode: model.code || null,
    codeMatch: model.code ? "exact" : "none",
    unregisteredCode: false,
    features: null,
    matchMethod: "manual",
    confidence: 1,
    reason: model.code ? `Dipilih dari kode model ${model.code}` : "Dipilih manual dari katalog",
    candidates: [{ id: model.id, brand: model.brand, modelName: model.modelName, code: model.code, score: 1 }],
    questions: [],
    compatibleSpareparts: model.compatibleSpareparts,
    manualRequired: false,
  };
}
