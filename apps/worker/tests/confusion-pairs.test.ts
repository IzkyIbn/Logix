import assert from "node:assert/strict";
import test from "node:test";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import {
  compareModelsDistinguishers,
  deriveHardwareProfile,
  determineScanCertainty,
  evaluateModelPhysics,
  rankVisualCandidates,
  type Features,
  type ModelRow,
} from "../src/lib/scan-scoring";

const fullCatalog: ModelRow[] = POPULAR_PHONE_MODELS.map((m) => ({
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

const modelById = new Map(fullCatalog.map((m) => [m.id, m]));
const codeByModel = new Map(POPULAR_PHONE_MODELS.map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]));

function byBrand(brand: string) {
  return fullCatalog.filter((m) => m.brand.toLowerCase().includes(brand.toLowerCase()));
}

test("Confusion pair: OPPO A17 (Micro-USB) vs OPPO A18/A38/A57/A78 (USB-C) separated by port photo", () => {
  const oppoPool = byBrand("OPPO");
  const microUsbFeatures: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    lensSizePattern: "2_ring_besar",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.22,
    flashPosition: "dalam_modul",
    portType: "micro_usb",
    audioJack: "bawah",
    sideFingerprint: true,
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    backFinish: "textured",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "2 ring kamera besar vertikal, tepi datar, port Micro-USB bawah, sidik jari samping.",
    rankedCandidates: [
      { id: "model-oppo-a78", confidence: 0.85, verdict: "strong_match", reason: "tebakan salah tanpa cek port" },
      { id: "model-oppo-a17", confidence: 0.78, verdict: "strong_match", reason: "cocok A17 Micro-USB" },
    ],
  };

  const ranked = rankVisualCandidates(microUsbFeatures, oppoPool, modelById, codeByModel, [], [], "OPPO");
  assert.equal(ranked[0].id, "model-oppo-a17", `Expected OPPO A17 via Micro-USB veto, got ${ranked[0].id}`);

  const a78Eval = evaluateModelPhysics(microUsbFeatures, modelById.get("model-oppo-a78")!, [], []);
  assert.ok(a78Eval.hardContradictions >= 1);
  assert.ok(a78Eval.score <= 0.34);

  const diffs = compareModelsDistinguishers(modelById.get("model-oppo-a17")!, modelById.get("model-oppo-a18")!);
  assert.ok(diffs.some((d) => d.includes("Micro-USB") && d.includes("USB-C")));
});

test("Confusion pair: Redmi 12C (Micro-USB + FP inside camera) vs Redmi 13C (USB-C + side FP)", () => {
  const redmiPool = byBrand("Redmi");
  const redmi12cFeatures: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "kotak",
    cameraStyle: "square_island",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.46,
    flashPosition: "dalam_modul",
    portType: "micro_usb",
    audioJack: "atas",
    fingerprintPosition: "dalam_modul_kamera",
    sideFingerprint: false,
    frameEdge: "curved",
    detectedBrand: "Xiaomi / Redmi",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Sidik jari dalam pulau kamera kotak lebar, port Micro-USB, jack 3.5mm atas.",
    rankedCandidates: [
      { id: "model-xiaomi-redmi-redmi-13c", confidence: 0.80, reason: "tebakan salah" },
    ],
  };

  const ranked = rankVisualCandidates(redmi12cFeatures, redmiPool, modelById, codeByModel, [], [], "Xiaomi / Redmi");
  assert.equal(ranked[0].id, "model-xiaomi-redmi-redmi-12c", `Expected Redmi 12C (Micro-USB), got ${ranked[0].id}`);

  // Without port visibility, Redmi 10C (USB-C) and Redmi 12C (Micro-USB) look like back-only twins.
  const backOnlyRanked = rankVisualCandidates(
    { ...redmi12cFeatures, portType: null },
    redmiPool,
    modelById,
    codeByModel,
    [],
    [],
    "Xiaomi / Redmi",
  );
  const certainty = determineScanCertainty(
    "none",
    backOnlyRanked.map((r) => ({ id: r.id, brand: r.brand, modelName: r.model_name, score: r.score })),
    { ...redmi12cFeatures, portType: null },
    modelById,
  );
  assert.equal(certainty.status, "uncertain");
  assert.ok(certainty.twinModels.length >= 2);
});

test("Physical twin models (OPPO A15 vs A15s) honestly report Belum Pasti without model code", () => {
  const oppoPool = byBrand("OPPO");
  const a15Features: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-kotak",
    cameraShape: "kotak",
    cameraStyle: "square_island",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.28,
    flashPosition: "dalam_modul",
    portType: "micro_usb",
    fingerprintPosition: "tengah_atas",
    frameEdge: "curved",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Pulau kamera kotak 3 lensa + sidik jari tengah belakang, Micro-USB.",
    rankedCandidates: [
      { id: "model-oppo-a15", confidence: 0.86, verdict: "strong_match" },
      { id: "model-oppo-a15s", confidence: 0.84, verdict: "strong_match" },
    ],
  };

  const ranked = rankVisualCandidates(a15Features, oppoPool, modelById, codeByModel, [], [], "OPPO");
  assert.ok(ranked[0].score <= 0.66, `Twin pair must cap confidence <= 0.66 without code, got ${ranked[0].score}`);
  const certainty = determineScanCertainty(
    "none",
    ranked.map((r) => ({ id: r.id, brand: r.brand, modelName: r.model_name, score: r.score })),
    a15Features,
    modelById,
  );
  assert.equal(certainty.status, "uncertain");
  assert.ok(certainty.uncertainReason?.includes("kembar fisik"));
});

test("Modification check (case / skin / aftermarket backdoor) caps confidence and reports Belum Pasti", () => {
  const oppoPool = byBrand("OPPO");
  const casedFeatures: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "persegi_panjang",
    cameraStyle: "two_big_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.26,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    modifications: {
      hasCase: true,
      hasSkinOrSticker: false,
      possibleAftermarketBack: false,
      note: "Casing silikon tebal menutupi tepi bodi dan tombol samping.",
    },
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "HP memakai casing sehingga tepi bodi dan port tidak terlihat.",
    rankedCandidates: [{ id: "model-oppo-a57", confidence: 0.90, verdict: "strong_match" }],
  };

  const ranked = rankVisualCandidates(casedFeatures, oppoPool, modelById, codeByModel, [], [], "OPPO");
  assert.ok(ranked[0].score <= 0.56, `Cased phone must cap <= 0.56, got ${ranked[0].score}`);
  const certainty = determineScanCertainty(
    "none",
    ranked.map((r) => ({ id: r.id, brand: r.brand, modelName: r.model_name, score: r.score })),
    casedFeatures,
    modelById,
  );
  assert.equal(certainty.status, "uncertain");
  assert.ok(certainty.uncertainReason?.includes("casing"));
});

test("Catalog profiles provide concrete port, jack, and side fingerprint distinguishers across brands", () => {
  const samsungA10s = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a10s")!);
  const samsungA15 = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a15")!);
  const samsungA54 = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a54-5g")!);
  const iphone14 = deriveHardwareProfile(modelById.get("model-iphone-14")!);
  const iphone15 = deriveHardwareProfile(modelById.get("model-iphone-15")!);

  assert.equal(samsungA10s.portType, "micro_usb");
  assert.equal(samsungA15.portType, "usb_c");
  assert.equal(samsungA15.sideFingerprint, true);
  assert.equal(samsungA15.fingerprintType, "samping");
  assert.equal(samsungA54.audioJack, "tidak_ada");
  assert.equal(samsungA54.fingerprintType, "dalam_layar");
  assert.equal(iphone14.portType, "lightning");
  assert.equal(iphone15.portType, "usb_c");
});

test("In-display fingerprint (dalam_layar) separates AMOLED models from side-FP and rear-FP models", () => {
  const oppoA57 = deriveHardwareProfile(modelById.get("model-oppo-a57")!);
  const oppoA78 = deriveHardwareProfile(modelById.get("model-oppo-a78")!);
  const redmiNote13 = deriveHardwareProfile(modelById.get("model-xiaomi-redmi-redmi-note-13")!);
  const tecnoCamon20 = deriveHardwareProfile(modelById.get("model-tecno-camon-20")!);
  const oppoA3s = deriveHardwareProfile(modelById.get("model-oppo-a3s")!);

  assert.equal(oppoA57.fingerprintType, "samping");
  assert.equal(oppoA78.fingerprintType, "dalam_layar");
  assert.equal(redmiNote13.fingerprintType, "dalam_layar");
  assert.equal(tecnoCamon20.fingerprintType, "dalam_layar");
  assert.equal(oppoA3s.fingerprintType, "tidak_ada");

  const diffs = compareModelsDistinguishers(modelById.get("model-oppo-a57")!, modelById.get("model-oppo-a78")!);
  assert.ok(diffs.some((d) => d.includes("di layar")));

  const inDisplayFeatures: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    lensSizePattern: "2_ring_besar",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.24,
    flashPosition: "dalam_modul",
    portType: "usb_c",
    fingerprintPosition: "dalam_layar",
    frameEdge: "flat",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "OPPO 2 ring kamera besar dengan sidik jari di layar.",
    rankedCandidates: [
      { id: "model-oppo-a57", confidence: 0.80 },
      { id: "model-oppo-a78", confidence: 0.78 },
    ],
  };
  const ranked = rankVisualCandidates(inDisplayFeatures, byBrand("OPPO"), modelById, codeByModel, [], [], "OPPO");
  assert.equal(ranked[0].id, "model-oppo-a78");
});

test("Ambiguous frameEdge misread on back-only photo does not drop exact camera match behind wrong lens count", () => {
  const oppoPool = byBrand("OPPO");
  const a57WithCurvedMisread: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    lensSizePattern: "2_ring_besar",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: null,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "curved",
    backFinish: "matte",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "2 ring kamera besar vertikal di kiri atas tanpa sidik jari belakang.",
    rankedCandidates: [
      { id: "model-oppo-a17", confidence: 0.736 },
      { id: "model-oppo-a57", confidence: 0.552 },
      { id: "model-oppo-a58", confidence: 0.46 },
    ],
  };

  const ranked = rankVisualCandidates(a57WithCurvedMisread, oppoPool, modelById, codeByModel, [], [], "OPPO");
  assert.notEqual(ranked[0].id, "model-oppo-a16");
  assert.ok(
    ["model-oppo-a17", "model-oppo-a57", "model-oppo-a58"].includes(ranked[0].id),
    `Expected 2-big-ring OPPO model instead of ${ranked[0].id}`,
  );
});

test("Audited catalog specs and 2024-2025 models have accurate ports, fingerprints, camera styles, and unique codes", () => {
  assert.ok(POPULAR_PHONE_MODELS.length >= 295, `Expected expanded catalog >= 295 models, got ${POPULAR_PHONE_MODELS.length}`);

  const codeSet = new Set<string>();
  const keySet = new Set<string>();
  for (const m of POPULAR_PHONE_MODELS) {
    assert.ok(!keySet.has(m.seedKey), `Duplicate seedKey: ${m.seedKey}`);
    keySet.add(m.seedKey);
    for (const c of m.codes) {
      const upper = c.code.toUpperCase();
      assert.ok(!codeSet.has(upper), `Duplicate model code: ${upper}`);
      codeSet.add(upper);
    }
  }

  const oppoA17k = deriveHardwareProfile(modelById.get("model-oppo-a17k")!);
  assert.equal(oppoA17k.fingerprintType, "samping");
  assert.equal(oppoA17k.portType, "micro_usb");

  const galaxyA13 = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a13")!);
  const galaxyA32 = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a32")!);
  const galaxyA36 = deriveHardwareProfile(modelById.get("model-samsung-galaxy-a36-5g")!);
  const redmiNote13 = deriveHardwareProfile(modelById.get("model-xiaomi-redmi-redmi-note-13")!);
  const iphone14Pro = deriveHardwareProfile(modelById.get("model-iphone-14-pro")!);
  const iphone16 = deriveHardwareProfile(modelById.get("model-iphone-16")!);
  const iphone16ProMax = deriveHardwareProfile(modelById.get("model-iphone-16-pro-max")!);
  const pocoC75 = deriveHardwareProfile(modelById.get("model-poco-c75")!);

  assert.equal(galaxyA13.cameraStyle, "frameless_rings");
  assert.equal(galaxyA13.fingerprintType, "samping");
  assert.equal(galaxyA32.cameraStyle, "frameless_rings");
  assert.equal(galaxyA32.fingerprintType, "dalam_layar");
  assert.equal(galaxyA36.cameraStyle, "slim_pill_vertical");
  assert.equal(galaxyA36.fingerprintType, "dalam_layar");
  assert.equal(redmiNote13.cameraStyle, "frameless_rings");
  assert.equal(redmiNote13.fingerprintType, "dalam_layar");
  assert.equal(iphone14Pro.portType, "lightning");
  assert.equal(iphone16.portType, "usb_c");
  assert.equal(iphone16.cameraStyle, "slim_pill_vertical");
  assert.equal(iphone16ProMax.portType, "usb_c");
  assert.equal(pocoC75.cameraStyle, "center_circle");
  assert.equal(pocoC75.fingerprintType, "samping");
});
