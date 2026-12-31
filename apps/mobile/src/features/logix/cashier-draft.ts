import type { ScanHistoryItemDto, ScanResultDto, SparepartDto } from "./types";

// Transient handoff from scan results to cashier cart without large URL params.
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

export function buildScanResultFromHistory(item: ScanHistoryItemDto): ScanResultDto {
  const targetModelId = item.confirmed_model_id ?? item.predicted_model_id;
  const fallbackCandidates =
    targetModelId && item.brand && item.model_name
      ? [
          {
            id: targetModelId,
            brand: item.brand,
            modelName: item.model_name,
            code: item.detected_code ?? "",
            score: item.confirmed_model_id ? 1 : (item.confidence ?? 0.6),
          },
        ]
      : [];
  const baseCandidates = item.candidates.length > 0 ? item.candidates : fallbackCandidates;
  const orderedCandidates =
    targetModelId && baseCandidates.some((c) => c.id === targetModelId)
      ? [
          ...baseCandidates.filter((c) => c.id === targetModelId),
          ...baseCandidates.filter((c) => c.id !== targetModelId),
        ]
      : baseCandidates;
  const pendingQuestions = (item.clarifications ?? [])
    .filter((q) => !q.answer && !q.decided)
    .map((q) => ({
      id: q.id,
      key: q.question_key,
      text: q.question_text,
      options: q.options ?? [],
    }));
  const isConfirmed = Boolean(item.confirmed_model_id);
  const isCorrected = Boolean(item.is_corrected);
  const matchMethod =
    item.match_method === "code" || item.match_method === "camera" ? item.match_method : "manual";
  const codeMatch =
    item.code_match === "exact" || item.code_match === "partial" ? item.code_match : "none";

  return {
    scanLogId: item.id,
    imageKey: item.image_key,
    imageUrl: item.imageUrl,
    brandHint: item.cameraFeatures?.detectedBrand ?? item.brand ?? null,
    certainty: isConfirmed ? "confident" : (item.confidence ?? 0) >= 0.72 ? "confident" : "uncertain",
    detectedCode: item.detected_code,
    ocrText: item.cameraFeatures?.ocrText ?? null,
    visualReasoning: item.cameraFeatures?.visualReasoning ?? null,
    codeMatch,
    unregisteredCode: Boolean(item.detected_code) && codeMatch === "none",
    features: item.cameraFeatures ?? null,
    matchMethod,
    confidence: item.confidence ?? 0,
    reason: isCorrected
      ? "Koreksi dari riwayat pindai sudah tersimpan di database AI bersama."
      : isConfirmed
        ? "Hasil pindai ini sudah dikonfirmasi benar dan tersimpan di database AI bersama."
        : item.cameraFeatures?.visualReasoning ||
          "Dibuka dari riwayat pindai. Ketuk Konfirmasi benar atau Bukan ini untuk memperbarui data AI.",
    candidates: orderedCandidates,
    questions: pendingQuestions,
    compatibleSpareparts: [],
    manualRequired: orderedCandidates.length === 0,
    reused: isConfirmed,
    alreadyConfirmed: isConfirmed,
    isCorrected,
  };
}
