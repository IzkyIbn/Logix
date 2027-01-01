import assert from "node:assert/strict";
import test from "node:test";
import { getBrandFieldGuide } from "../src/lib/ai-skills/brand-field-guide";
import {
  extractCameraTextClues,
  extractCodesFromText,
  findFuzzyCatalogCodeMatches,
  normalizeOcrCodeVariants,
} from "../src/lib/ai-skills/ocr-camera-text-skill";
import {
  MODEL_MICRO_PROFILES,
  getModelMicroProfile,
  scoreMicroDetailTieBreaker,
} from "../src/lib/ai-skills/micro-details-guide";
import { buildShopMemoryBriefing } from "../src/lib/ai-skills/shop-memory-skill";
import {
  FALLBACK_VISION_MODELS,
  isQuotaExhaustedError,
  mergeEnsembleObservations,
  runDualBrainStage1,
  shouldConsultSecondary,
} from "../src/lib/ai-skills/vision-ensemble-skill";
import type { AppEnv } from "../src/types";
import type { Features, ModelRow } from "../src/lib/scan-scoring";

test("Brand field guide returns specific hardware signatures for Indonesian brands", () => {
  const oppoGuide = getBrandFieldGuide("OPPO");
  assert.ok(oppoGuide.includes("A5s / A12"));
  assert.ok(oppoGuide.includes("A57 / A77s"));
  const samsungGuide = getBrandFieldGuide("Samsung");
  assert.ok(samsungGuide.includes("frameless"));
  const genericGuide = getBrandFieldGuide(null);
  assert.ok(genericGuide.includes("2022-2025"));
});

test("OCR camera text skill extracts spaced Postel codes and implied lens counts", () => {
  const codes = extractCodesFromText("oppo Tipe: CPH 2015 IMEI 862345");
  assert.ok(codes.includes("CPH2015"), `Expected CPH2015 in ${JSON.stringify(codes)}`);

  const triple = extractCameraTextClues("50MP AI TRIPLE CAMERA");
  assert.equal(triple.impliedLensCount, 3);
  assert.equal(triple.megapixels, "50MP");

  const quad = extractCameraTextClues("48MP AI QUAD CAMERA");
  assert.equal(quad.impliedLensCount, 4);

  const modern = extractCodesFromText(
    "Model: 2312DRA50G | 25028RN03A | KJ5 | A665L | I2302 | ALI-NX1 | Tipe: 1904 | Tahun 2024",
  );
  assert.ok(modern.includes("2312DRA50G"));
  assert.ok(modern.includes("25028RN03A"));
  assert.ok(modern.includes("KJ5"));
  assert.ok(modern.includes("A665L"));
  assert.ok(modern.includes("I2302"));
  assert.ok(modern.includes("ALI-NX1"));
  assert.ok(modern.includes("1904"));
  assert.equal(modern.includes("2024"), false, "Plain year must not be extracted as a model code");
});

test("Shop memory skill generates confusion warnings scoped to the selected brand", () => {
  const models = new Map<string, ModelRow>([
    [
      "model-oppo-a57",
      {
        id: "model-oppo-a57",
        brand: "OPPO",
        model_name: "A57",
        camera_count: 2,
        camera_layout: "2-vertikal",
        camera_shape: "persegi_panjang",
        camera_position: "kiri_atas",
        camera_module_width_ratio: 0.26,
        flash_position: "dalam_modul",
        has_back_fingerprint_sensor: 0,
        fingerprint_position: "tidak_ada",
        correction_count: 0,
      },
    ],
    [
      "model-oppo-a12",
      {
        id: "model-oppo-a12",
        brand: "OPPO",
        model_name: "A12",
        camera_count: 2,
        camera_layout: "2-horizontal",
        camera_shape: "pil",
        camera_position: "kiri_atas",
        camera_module_width_ratio: 0.28,
        flash_position: "dalam_modul",
        has_back_fingerprint_sensor: 1,
        fingerprint_position: "tengah_atas",
        correction_count: 2,
      },
    ],
  ]);

  const briefing = buildShopMemoryBriefing(
    [
      {
        wrong_model_id: "model-oppo-a57",
        correct_model_id: "model-oppo-a12",
        wrong_count: 3,
        last_camera_features: null,
      },
    ],
    models,
    "OPPO",
  );
  assert.ok(briefing.includes("OPPO A57"));
  assert.ok(briefing.includes("OPPO A12"));
  assert.ok(briefing.includes("3x koreksi toko"));
});

test("Dual-brain ensemble merges OCR across both models, boosts consensus guesses, and flags disagreements", () => {
  const gemma4: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-vertikal",
    cameraShape: "pil",
    cameraStyle: "slim_pill_vertical",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.16,
    flashPosition: "bawah_modul",
    frameEdge: "curved",
    fingerprintPosition: "tengah_atas",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "AI TRIPLE CAMERA",
    visualReasoning: "3 lensa vertikal modul pil + sidik jari tengah.",
    freeModelGuesses: [{ name: "OPPO A31", confidence: 0.72, reason: "3 lensa pil + sidik jari" }],
    rankedCandidates: [],
  };

  const llama4: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.2,
    flashPosition: "dalam_modul",
    frameEdge: "curved",
    fingerprintPosition: "tengah_atas",
    detectedBrand: "OPPO",
    detectedCode: "CPH2015",
    detectedModelName: null,
    ocrText: "Tipe: CPH2015",
    visualReasoning: "2 lensa vertikal.",
    freeModelGuesses: [{ name: "OPPO A31", confidence: 0.65, reason: "cocok A31" }],
    rankedCandidates: [],
  };

  const { merged, disagreements } = mergeEnsembleObservations(gemma4, llama4);
  assert.equal(merged.detectedCode, "CPH2015");
  assert.equal(merged.cameraCount, 3);
  assert.ok(disagreements.length >= 1);
  assert.ok(merged.freeModelGuesses?.[0].name === "OPPO A31");
  assert.ok((merged.freeModelGuesses?.[0].confidence ?? 0) >= 0.8);
  assert.ok(merged.freeModelGuesses?.[0].reason?.includes("Sepakat 2 AI"));

  // Disagreement on rear fingerprint presence defers to Stage 2 (null) instead of forcing a false hard veto.
  const fpConflict = mergeEnsembleObservations(
    { ...gemma4, fingerprintPosition: "tengah_atas" },
    { ...llama4, fingerprintPosition: "tidak_ada" },
  );
  assert.equal(fpConflict.merged.fingerprintPosition, null);
  assert.ok(fpConflict.disagreements.some((d) => d.includes("sidik jari belakang")));
});

test("Quota error detector, non-deprecated fallback list, and adaptive dual-brain work as designed", async () => {
  assert.equal(
    isQuotaExhaustedError(new Error("4006: you have used up your daily free allocation of 10,000 neurons")),
    true,
  );
  assert.equal(isQuotaExhaustedError(new Error("AI_TIMEOUT_gemma-4-26b")), false);
  assert.equal(
    FALLBACK_VISION_MODELS.some((m) => String(m.id).includes("gemma-3-12b")),
    false,
  );

  const clearPrimary: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-vertikal",
    cameraShape: "persegi_panjang",
    cameraStyle: "rectangular_island",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.24,
    flashPosition: "dalam_modul",
    fingerprintPosition: "samping_tombol_power",
    detectedBrand: "Vivo",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "vivo",
    visualReasoning: "3 lensa vertikal dengan strip flash perak.",
    freeModelGuesses: [{ name: "Vivo Y21s", confidence: 0.82, reason: "50MP + strip perak" }],
    rankedCandidates: [],
  };
  assert.equal(shouldConsultSecondary(clearPrimary), false);
  assert.equal(shouldConsultSecondary({ ...clearPrimary, detectedCode: "V2110" }), true);
  assert.equal(shouldConsultSecondary({ ...clearPrimary, detectedBrand: null }), true);
  assert.equal(
    shouldConsultSecondary({ ...clearPrimary, freeModelGuesses: [{ name: "Vivo Y21s", confidence: 0.55 }] }),
    true,
  );

  const calledModels: string[] = [];
  const fakeAiConfident = {
    run: async (modelId: string) => {
      calledModels.push(modelId);
      return {
        response: JSON.stringify({
          detectedBrand: "Vivo",
          cameraVisible: true,
          cameraCount: 3,
          cameraShape: "persegi_panjang",
          cameraLayout: "3-vertikal",
          freeModelGuesses: [{ name: "Vivo Y21s", confidence: 0.84, reason: "50MP strip perak" }],
        }),
      };
    },
  } as unknown as AppEnv["Bindings"]["AI"];

  const singleRes = await runDualBrainStage1(
    fakeAiConfident,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    "sys",
    "usr",
    2000,
  );
  assert.equal(calledModels.length, 1);
  assert.equal(singleRes.modelsUsed.length, 1);

  const quotaCalls: string[] = [];
  const fakeAiQuota = {
    run: async (modelId: string) => {
      quotaCalls.push(modelId);
      throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
    },
  } as unknown as AppEnv["Bindings"]["AI"];

  await assert.rejects(
    () =>
      runDualBrainStage1(
        fakeAiQuota,
        [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
        "sys",
        "usr",
        2000,
      ),
    /4006/,
  );
  assert.equal(quotaCalls.length, 1);
});

test("OCR code normalization fixes letter-for-digit slips and fuzzy matcher recovers 1-char OCR errors safely", () => {
  assert.ok(normalizeOcrCodeVariants("CPH22O9").includes("CPH2209"));
  assert.ok(normalizeOcrCodeVariants("X6B50").includes("X6850"));
  assert.ok(normalizeOcrCodeVariants("SM-A1S5F").includes("SM-A155F"));
  assert.ok(normalizeOcrCodeVariants("RMX3B30").includes("RMX3830"));

  const catalog = [
    { phone_model_id: "m-oppo-a16", code: "CPH2269" },
    { phone_model_id: "m-oppo-a16k", code: "CPH2349" },
    { phone_model_id: "m-realme-c21", code: "RMX2269" },
    { phone_model_id: "m-infinix-note40", code: "X6853" },
    { phone_model_id: "m-tecno-short", code: "KJ5" },
  ];

  // Visually confusable 1-char slip: 8 <-> 6
  const fuzzyCph = findFuzzyCatalogCodeMatches("CPH2289", catalog);
  assert.equal(fuzzyCph.length, 1);
  assert.equal(fuzzyCph[0].phone_model_id, "m-oppo-a16");
  assert.equal(fuzzyCph[0].distance, 1);
  assert.equal(fuzzyCph[0].visuallyConfusable, true);

  // Prefix mismatch must never match (RMX2269 vs CPH2269)
  const crossPrefix = findFuzzyCatalogCodeMatches("RMX2289", catalog);
  assert.equal(crossPrefix.length, 1);
  assert.equal(crossPrefix[0].phone_model_id, "m-realme-c21");

  // Two-character difference must be rejected
  assert.equal(findFuzzyCatalogCodeMatches("CPH2989", catalog).length, 0);

  // Codes shorter than 5 chars must not fuzzy-match
  assert.equal(findFuzzyCatalogCodeMatches("KJ6", catalog).length, 0);
});

test("Expanded micro-details catalog covers 100+ Indonesian phone models and breaks twin ties cleanly", () => {
  const totalProfiles = Object.keys(MODEL_MICRO_PROFILES).length;
  assert.ok(totalProfiles >= 100, `Expected >= 100 micro-detail profiles, got ${totalProfiles}`);

  // Key Indonesian models across major brands exist
  assert.ok(getModelMicroProfile("Infinix", "Note 40 Pro"));
  assert.ok(getModelMicroProfile("Samsung", "Galaxy A55 5G"));
  assert.ok(getModelMicroProfile("POCO", "X6 Pro 5G"));
  assert.ok(getModelMicroProfile("Vivo", "V40"));
  assert.ok(getModelMicroProfile("Tecno", "Camon 30"));
  assert.ok(getModelMicroProfile("itel", "S24"));
  assert.ok(getModelMicroProfile("iPhone", "16"));

  // Key Island + colorway separates Galaxy A55 from A54
  const a55Hit = scoreMicroDetailTieBreaker(
    { backColor: "Awesome Lilac", microDetails: "bingkai aluminium datar dengan tonjolan Key Island" },
    "Samsung",
    "Galaxy A55 5G",
  );
  const a54Hit = scoreMicroDetailTieBreaker(
    { backColor: "Awesome Lilac", microDetails: "bingkai aluminium datar dengan tonjolan Key Island" },
    "Samsung",
    "Galaxy A54 5G",
  );
  assert.ok(a55Hit.delta > a54Hit.delta, `Expected A55 (${a55Hit.delta}) > A54 (${a54Hit.delta})`);

  // 108MP vs 50MP stamp cleanly separates Infinix Hot 40 Pro vs Hot 40i
  const hot40ProHit = scoreMicroDetailTieBreaker({ cameraText: "108MP AI CAMERA" }, "Infinix", "Hot 40 Pro");
  const hot40iHit = scoreMicroDetailTieBreaker({ cameraText: "108MP AI CAMERA" }, "Infinix", "Hot 40i");
  assert.ok(hot40ProHit.delta > 0 && hot40iHit.delta < 0);
});
