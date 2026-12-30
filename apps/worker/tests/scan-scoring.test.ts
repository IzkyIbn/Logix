import assert from "node:assert/strict";
import test from "node:test";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import {
  deriveHardwareProfile,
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
  release_year: m.releaseYear,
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
  const features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "slim_pill_vertical",
    cameraPosition: "tengah_atas",
    cameraModuleWidthRatio: 0.18,
    flashPosition: "atas_modul",
    frameEdge: "curved",
    fingerprintPosition: normalizeFingerprint("tengah"),
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "HP OPPO bodi melengkung dengan 2 kamera pil vertikal di tengah atas dan sidik jari di tengah.",
    rankedCandidates: [
      { id: "model-oppo-a57", confidence: 0.88, reason: "2 kamera vertikal" },
      { id: "model-oppo-a17", confidence: 0.78, reason: "2 kamera vertikal pil" },
      { id: "model-oppo-a78", confidence: 0.76, reason: "2 kamera pil" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  assert.ok(ranked.length >= 2);
  const topModel = modelById.get(ranked[0].id)!;
  assert.equal(topModel.has_back_fingerprint_sensor, 1);
  assert.ok(["model-oppo-f11", "model-oppo-f11-pro"].includes(ranked[0].id));

  const a57Physics = evaluateModelPhysics(features, modelById.get("model-oppo-a57")!, [], []);
  assert.ok(a57Physics.hardContradictions >= 2);
  assert.ok(a57Physics.score <= 0.34);
  assert.ok(!ranked.slice(0, 4).some((c) => c.id === "model-oppo-a57" && c.score > 0.36));
});

test("Body frame (curved vs flat) and camera style (horizontal pill vs two big rings) reject wrong models", () => {
  const features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-horizontal",
    cameraShape: "pil",
    cameraStyle: "slim_pill_horizontal",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.28,
    flashPosition: "dalam_modul",
    frameEdge: "curved",
    fingerprintPosition: "tengah_atas",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Bodi belakang melengkung, modul pil horizontal 2 lensa di kiri atas, sidik jari tengah belakang.",
    rankedCandidates: [
      { id: "model-oppo-a78", confidence: 0.85, reason: "tebakan salah" },
      { id: "model-oppo-a18", confidence: 0.80, reason: "tebakan salah" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  assert.ok(
    ["model-oppo-a5s", "model-oppo-a12", "model-oppo-a11k", "model-oppo-f9", "model-oppo-a7"].includes(ranked[0].id),
    `Expected curved horizontal-pill rear-FP OPPO model, got ${ranked[0].id}`,
  );
  // 5 nearly identical curved horizontal-pill models exist -> ambiguity cap keeps score honest <= 0.64!
  assert.ok(ranked[0].score <= 0.65, `Expected honest ambiguity-capped score <= 0.65, got ${ranked[0].score}`);
});

test("Stage-2 visual mismatch rejection vetoes candidates even if coarse tags look similar", () => {
  const features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.22,
    flashPosition: "dalam_modul",
    frameEdge: "flat",
    fingerprintPosition: null,
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "2 lensa vertikal, sidik jari tidak terlihat.",
    verifierRan: true,
    verifierRejectedAll: true,
    mismatchExplanation: "Bentuk modul kamera dan bodi tidak cocok dengan kandidat katalog.",
    rankedCandidates: [
      { id: "model-oppo-a78", confidence: 0.18, verdict: "mismatch", reason: "bodi dan ring kamera berbeda" },
      { id: "model-oppo-a18", confidence: 0.18, verdict: "mismatch", reason: "modul kamera berbeda" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  assert.ok(ranked[0].score <= 0.45, `Expected rejected scan to cap <= 0.45, got ${ranked[0].score}`);
  const a78 = ranked.find((c) => c.id === "model-oppo-a78");
  if (a78) assert.ok(a78.score <= 0.30);
});

test("deriveHardwareProfile accurately separates curved older models from flat modern models", () => {
  const a12 = deriveHardwareProfile(modelById.get("model-oppo-a12")!);
  const a57 = deriveHardwareProfile(modelById.get("model-oppo-a57")!);
  assert.equal(a12.frameEdge, "curved");
  assert.equal(a12.cameraStyle, "slim_pill_horizontal");
  assert.equal(a57.frameEdge, "flat");
  assert.equal(a57.cameraStyle, "two_big_rings");
});
