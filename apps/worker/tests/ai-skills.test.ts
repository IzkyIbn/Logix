import assert from "node:assert/strict";
import test from "node:test";
import { getBrandFieldGuide } from "../src/lib/ai-skills/brand-field-guide";
import { extractCameraTextClues, extractCodesFromText } from "../src/lib/ai-skills/ocr-camera-text-skill";
import { buildShopMemoryBriefing } from "../src/lib/ai-skills/shop-memory-skill";
import { mergeEnsembleObservations } from "../src/lib/ai-skills/vision-ensemble-skill";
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
  // OCR from Llama 4 is preserved!
  assert.equal(merged.detectedCode, "CPH2015");
  // Camera text "AI TRIPLE CAMERA" resolves 3 vs 2 lens disagreement to 3!
  assert.equal(merged.cameraCount, 3);
  assert.ok(disagreements.length >= 1);
  // Consensus guess "OPPO A31" receives a 2-AI consensus boost!
  assert.ok(merged.freeModelGuesses?.[0].name === "OPPO A31");
  assert.ok((merged.freeModelGuesses?.[0].confidence ?? 0) >= 0.8);
  assert.ok(merged.freeModelGuesses?.[0].reason?.includes("Sepakat 2 AI"));
});
