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

test("normalizeFingerprint maps 'samping' / 'side_button' to side power button, never rear camera sensor", () => {
  assert.equal(normalizeFingerprint("samping"), "samping_tombol_power");
  assert.equal(normalizeFingerprint("side_button"), "samping_tombol_power");
  assert.equal(normalizeFingerprint("side_(not_visible)"), null);
  assert.equal(normalizeFingerprint("not_visible"), null);
  assert.equal(normalizeFingerprint("belakang"), "tengah_atas");
  assert.equal(normalizeFingerprint("samping_modul"), "samping_modul");
  assert.equal(normalizeFingerprint("dalam_layar"), "dalam_layar");
});

test("Stage-2 mismatch rejection always ranks strictly below verifier-confirmed candidates", () => {
  const features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.25,
    flashPosition: "dalam_modul",
    frameEdge: "curved",
    fingerprintPosition: "tengah_atas",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Verifikasi visual cocok horizontal pill rear FP.",
    verifierRan: true,
    rankedCandidates: [
      { id: "model-oppo-a5s", confidence: 0.80, verdict: "strong_match", reason: "2 lensa horizontal pil" },
      { id: "model-oppo-a53", confidence: 0.18, verdict: "mismatch", reason: "bukan 3 lensa persegi panjang" },
      { id: "model-oppo-a33", confidence: 0.18, verdict: "mismatch", reason: "bukan 3 lensa persegi panjang" },
    ],
  };

  const ranked = rankVisualCandidates(features, oppoCatalog, modelById, codeByModel, [], [], "OPPO");
  const idxA5s = ranked.findIndex((c) => c.id === "model-oppo-a5s");
  const idxA53 = ranked.findIndex((c) => c.id === "model-oppo-a53");
  assert.ok(idxA5s >= 0, "Expected verified strong_match OPPO A5s in top 4");
  assert.ok(idxA53 === -1 || idxA5s < idxA53, "Rejected OPPO A53 must never outrank verified OPPO A5s");
});

test("Center camera position separates center-mounted models from corner models", () => {
  const redmiCatalog: ModelRow[] = POPULAR_PHONE_MODELS.filter((m) => m.brand === "Xiaomi / Redmi").map((m) => ({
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
  const rMap = new Map(redmiCatalog.map((m) => [m.id, m]));
  const rCodes = new Map(
    POPULAR_PHONE_MODELS.filter((m) => m.brand === "Xiaomi / Redmi").map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]),
  );
  const features: Features = {
    cameraVisible: true,
    cameraCount: 4,
    cameraLayout: "4-vertikal",
    cameraShape: "pil",
    cameraStyle: "slim_pill_vertical",
    cameraPosition: "tengah_atas",
    cameraModuleWidthRatio: 0.34,
    flashPosition: "samping_kanan",
    frameEdge: "curved",
    fingerprintPosition: "dalam_modul_kamera",
    detectedBrand: "Xiaomi / Redmi",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "Redmi",
    visualReasoning: "Pil vertikal 4 lensa tengah atas dengan sidik jari di bawah modul.",
    verifierRan: true,
    rankedCandidates: [
      { id: "model-xiaomi-redmi-redmi-9", confidence: 0.85, verdict: "strong_match", reason: "khas Redmi 9" },
    ],
  };
  const ranked = rankVisualCandidates(features, redmiCatalog, rMap, rCodes, [], [], "Xiaomi / Redmi");
  assert.equal(ranked[0].id, "model-xiaomi-redmi-redmi-9");
});

test("sideFingerprint=false on back-only photo does not hard-veto side-fingerprint models", () => {
  const samsungA13Spec = POPULAR_PHONE_MODELS.find((m) => m.seedKey === "samsung-galaxy-a13");
  assert.ok(samsungA13Spec, "Expected Samsung Galaxy A13 in catalog");
  const a13: ModelRow = {
    id: `model-${samsungA13Spec.seedKey}`,
    brand: samsungA13Spec.brand,
    model_name: samsungA13Spec.modelName,
    release_year: samsungA13Spec.releaseYear,
    camera_count: samsungA13Spec.cameraCount,
    camera_layout: samsungA13Spec.cameraLayout,
    camera_shape: samsungA13Spec.cameraShape,
    camera_position: samsungA13Spec.cameraPosition,
    camera_module_width_ratio: samsungA13Spec.cameraModuleWidthRatio,
    flash_position: samsungA13Spec.flashPosition,
    has_back_fingerprint_sensor: samsungA13Spec.hasBackFingerprintSensor ? 1 : 0,
    fingerprint_position: samsungA13Spec.fingerprintPosition,
    correction_count: 0,
  };
  const evalResult = evaluateModelPhysics(
    {
      cameraVisible: true,
      cameraCount: 4,
      cameraLayout: "4-l",
      cameraShape: "bulat",
      cameraStyle: "frameless_rings",
      cameraPosition: "kiri_atas",
      cameraModuleWidthRatio: 0.2,
      flashPosition: "samping_kanan",
      fingerprintPosition: "tidak_ada",
      sideFingerprint: false,
      frameEdge: "curved",
      detectedBrand: "Samsung",
      detectedCode: null,
      detectedModelName: null,
      ocrText: "SAMSUNG",
      visualReasoning: "4 lensa terpisah tanpa pulau kamera.",
      rankedCandidates: [],
    },
    a13,
    [],
    [],
  );
  assert.equal(evalResult.hardContradictions, 0);
  assert.ok(evalResult.score >= 0.72, `Expected >= 0.72, got ${evalResult.score}`);
});
