import assert from "node:assert/strict";
import test from "node:test";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import {
  evaluateModelPhysics,
  normalizeFingerprint,
  rankVisualCandidates,
  type Features,
  type ModelRow,
} from "../src/lib/scan-scoring";

const oppoCatalog: ModelRow[] = POPULAR_PHONE_MODELS.filter((m) => m.brand === "OPPO").map((m) => ({
  id: `model-${m.seedKey}`,
  brand: m.brand,
  model_name: m.modelName,
  camera_count: m.cameraCount,
  camera_layout: m.cameraLayout,
  camera_shape: m.cameraShape,
  camera_position: m.cameraPosition,
  camera_module_width_ratio: m.cameraModuleWidthRatio,
  flash_position: m.flashPosition,
  has_back_fingerprint_sensor: m.hasBackFingerprintSensor ? 1 : 0,
  fingerprint_position: m.fingerprintPosition,
  correction_count: 0,
}));

const modelById = new Map(oppoCatalog.map((m) => [m.id, m]));
const codeByModel = new Map(
  POPULAR_PHONE_MODELS.filter((m) => m.brand === "OPPO").map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]),
);

test("Back fingerprint sensor vetoes OPPO A57/A17/A78 even when LLM hallucinates them at high confidence", () => {
  // Exact failure case from user screenshot: 2 lenses, pill module, vertical, rear center fingerprint.
  const features: Features = {
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraPosition: "tengah_atas",
    cameraModuleWidthRatio: 0.18,
    flashPosition: "dalam_modul",
    fingerprintPosition: normalizeFingerprint("tengah"), // -> "tengah_punggung"
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "HP OPPO dengan 2 kamera belakang, modul pil vertikal, dan sidik jari di tengah.",
    // Simulate Llama 4 wrongly guessing non-fingerprint models at high confidence!
    rankedCandidates: [
      { id: "model-oppo-a57", confidence: 0.88, reason: "2 kamera vertikal" },
      { id: "model-oppo-a17", confidence: 0.78, reason: "2 kamera vertikal pil" },
      { id: "model-oppo-a78", confidence: 0.76, reason: "2 kamera pil" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  assert.ok(ranked.length >= 2);

  // Top candidates MUST have a physical back fingerprint sensor (F11 / F11 Pro / A5s / A12 / F9)!
  const topModel = modelById.get(ranked[0].id)!;
  assert.equal(
    topModel.has_back_fingerprint_sensor,
    1,
    `Expected top model to have rear fingerprint, got ${topModel.brand} ${topModel.model_name}`,
  );
  assert.ok(
    ["model-oppo-f11", "model-oppo-f11-pro"].includes(ranked[0].id),
    `Expected OPPO F11 / F11 Pro to rank #1 for 2-vertical pill + rear center fingerprint, got ${ranked[0].id}`,
  );

  // OPPO A57 MUST be heavily penalized below 0.36 because it contradicts rear fingerprint AND camera shape!
  const a57Physics = evaluateModelPhysics(features, modelById.get("model-oppo-a57")!, [], []);
  assert.ok(a57Physics.hardContradictions >= 1);
  assert.ok(a57Physics.score <= 0.35, `Expected A57 physics score <= 0.35, got ${a57Physics.score}`);
  assert.ok(
    !ranked.slice(0, 4).some((c) => c.id === "model-oppo-a57" && c.score > 0.36),
    "OPPO A57 must never score > 36% when a rear fingerprint sensor is observed",
  );
});

test("Smooth back without fingerprint vetoes rear-fingerprint models", () => {
  const features: Features = {
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "persegi_panjang",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.26,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "HP OPPO punggung polos tanpa sidik jari belakang, 2 lensa vertikal persegi panjang.",
    rankedCandidates: [
      { id: "model-oppo-f11", confidence: 0.85, reason: "tebakan salah" },
      { id: "model-oppo-a57", confidence: 0.80, reason: "2 lensa vertikal kotak" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  assert.equal(modelById.get(ranked[0].id)?.has_back_fingerprint_sensor, 0);
  assert.ok(["model-oppo-a57", "model-oppo-a77s", "model-oppo-a60"].includes(ranked[0].id));
  const f11Physics = evaluateModelPhysics(features, modelById.get("model-oppo-f11")!, [], []);
  assert.ok(f11Physics.hardContradictions >= 1);
  assert.ok(f11Physics.score <= 0.42);
});

test("Camera shape contradiction caps confidence honestly", () => {
  const features: Features = {
    cameraCount: 3,
    cameraLayout: "3-kotak",
    cameraShape: "kotak",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.28,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tengah_punggung",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Modul kotak 3 kamera + sidik jari tengah.",
    rankedCandidates: [{ id: "model-oppo-a31", confidence: 0.9, reason: "3 kamera" }],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  // OPPO A15 / A15s (3-kotak, kotak, kiri_atas, tengah_atas) MUST beat OPPO A31 (pil)!
  assert.ok(
    ["model-oppo-a15", "model-oppo-a15s"].includes(ranked[0].id),
    `Expected OPPO A15/A15s to rank #1 over pill-module A31, got ${ranked[0].id}`,
  );
  const a31Physics = evaluateModelPhysics(features, modelById.get("model-oppo-a31")!, [], []);
  assert.ok(a31Physics.maxAllowedScore <= 0.54, `Expected pill-vs-kotak cap <= 0.54, got ${a31Physics.maxAllowedScore}`);
});
