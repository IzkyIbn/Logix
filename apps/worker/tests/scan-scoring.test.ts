import assert from "node:assert/strict";
import test from "node:test";
import { POPULAR_PHONE_MODELS } from "../src/data/popular-models";
import {
  buildVerifiedExactCodeReason,
  deriveHardwareProfile,
  evaluateModelPhysics,
  isOcrCodePhysicallyCompatible,
  normalizeFingerprint,
  normalizeLayout,
  rankVisualCandidates,
  reconcileExactCodeFeatures,
  sanitizeBackOnlyObservations,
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

test("POPULAR_PHONE_MODELS has zero duplicate model codes and accurate audited specs", () => {
  const seenCodes = new Map<string, string>();
  for (const model of POPULAR_PHONE_MODELS) {
    for (const item of model.codes) {
      const code = item.code.toUpperCase();
      assert.ok(
        !seenCodes.has(code),
        `Duplicate model code ${code} shared by ${seenCodes.get(code)} and ${model.brand} ${model.modelName}`,
      );
      seenCodes.set(code, `${model.brand} ${model.modelName}`);
    }
  }

  assert.equal(seenCodes.get("CPH2269"), "OPPO A16");
  assert.equal(seenCodes.get("CPH2239"), "OPPO A54");
  assert.equal(seenCodes.get("A3293"), "iPhone 16 Pro");
  assert.equal(seenCodes.get("A3083"), "iPhone 16 Pro");
  assert.equal(seenCodes.get("CPH2701"), "OPPO Reno 13 F");
  assert.equal(seenCodes.get("V2424"), "Vivo V40 Lite");
  assert.equal(seenCodes.get("V2315"), "Vivo Y28");
  assert.equal(seenCodes.get("V2412"), "Vivo Y100");
  assert.equal(seenCodes.get("KI5K"), "Tecno Spark 10C");
  assert.equal(seenCodes.get("X688C"), "Infinix Hot 11 Play");
  assert.equal(seenCodes.get("X688"), "Infinix Hot 10 Play");

  const redmi10cSpec = POPULAR_PHONE_MODELS.find((m) => m.seedKey === "xiaomi-redmi-redmi-10c")!;
  const redmiA2Spec = POPULAR_PHONE_MODELS.find((m) => m.seedKey === "xiaomi-redmi-redmi-a2")!;
  const oppoA16Spec = POPULAR_PHONE_MODELS.find((m) => m.seedKey === "oppo-a16")!;
  assert.equal(
    deriveHardwareProfile({
      id: `model-${redmi10cSpec.seedKey}`,
      brand: redmi10cSpec.brand,
      model_name: redmi10cSpec.modelName,
      release_year: redmi10cSpec.releaseYear,
      camera_count: redmi10cSpec.cameraCount,
      camera_layout: redmi10cSpec.cameraLayout,
      camera_shape: redmi10cSpec.cameraShape,
      camera_position: redmi10cSpec.cameraPosition,
      camera_module_width_ratio: redmi10cSpec.cameraModuleWidthRatio,
      flash_position: redmi10cSpec.flashPosition,
      has_back_fingerprint_sensor: redmi10cSpec.hasBackFingerprintSensor ? 1 : 0,
      fingerprint_position: redmi10cSpec.fingerprintPosition,
      correction_count: 0,
    }).portType,
    "usb_c",
  );
  assert.equal(redmiA2Spec.hasBackFingerprintSensor, false);
  assert.equal(
    deriveHardwareProfile({
      id: `model-${redmiA2Spec.seedKey}`,
      brand: redmiA2Spec.brand,
      model_name: redmiA2Spec.modelName,
      release_year: redmiA2Spec.releaseYear,
      camera_count: redmiA2Spec.cameraCount,
      camera_layout: redmiA2Spec.cameraLayout,
      camera_shape: redmiA2Spec.cameraShape,
      camera_position: redmiA2Spec.cameraPosition,
      camera_module_width_ratio: redmiA2Spec.cameraModuleWidthRatio,
      flash_position: redmiA2Spec.flashPosition,
      has_back_fingerprint_sensor: 0,
      fingerprint_position: "tidak_ada",
      correction_count: 0,
    }).fingerprintType,
    "tidak_ada",
  );
  assert.equal(
    deriveHardwareProfile({
      id: `model-${oppoA16Spec.seedKey}`,
      brand: oppoA16Spec.brand,
      model_name: oppoA16Spec.modelName,
      release_year: oppoA16Spec.releaseYear,
      camera_count: oppoA16Spec.cameraCount,
      camera_layout: oppoA16Spec.cameraLayout,
      camera_shape: oppoA16Spec.cameraShape,
      camera_position: oppoA16Spec.cameraPosition,
      camera_module_width_ratio: oppoA16Spec.cameraModuleWidthRatio,
      flash_position: oppoA16Spec.flashPosition,
      has_back_fingerprint_sensor: 0,
      fingerprint_position: "tidak_ada",
      correction_count: 0,
    }).portType,
    "usb_c",
  );
});

test("reconcileExactCodeFeatures removes hallucinated wrong model name and wrong port on back-only OPPO A16 scan", () => {
  const a16 = modelById.get("model-oppo-a16")!;
  const rawFeatures: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-vertikal",
    cameraShape: "persegi_panjang",
    cameraStyle: "rectangular_island",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.25,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    portType: "micro_usb",
    frameEdge: "curved",
    detectedBrand: "OPPO",
    detectedCode: "CPH2269",
    detectedModelName: "OPPO A54",
    ocrText: "Tipe: CPH2269 Model: CPH2269",
    visualReasoning:
      "Berdasarkan stiker Postel, terbaca jelas kode Tipe: CPH2269 yang merupakan kode resmi untuk OPPO A54.",
    rankedCandidates: [],
  };

  const reconciled = reconcileExactCodeFeatures(rawFeatures, a16, "CPH2269", false);
  assert.equal(reconciled.detectedModelName, "OPPO A16");
  assert.equal(reconciled.portType, null);
  assert.ok(reconciled.visualReasoning?.includes("CPH2269"));
  assert.ok(reconciled.visualReasoning?.includes("OPPO A16"));
  assert.ok(!reconciled.visualReasoning?.includes("A54"));

  const withPortsPhoto = reconcileExactCodeFeatures({ ...rawFeatures, portType: "usb_c" }, a16, "CPH2269", true);
  assert.equal(withPortsPhoto.portType, "usb_c");

  const directReason = buildVerifiedExactCodeReason(a16, "CPH2269", reconciled);
  assert.ok(directReason.startsWith("Kode model CPH2269 cocok persis dengan OPPO A16"));
});

test("sanitizeBackOnlyObservations strips hallucinated in-display/side/samping_modul FP and rejects front-screen photos", () => {
  const base: Features = {
    cameraVisible: true,
    cameraCount: 4,
    cameraLayout: "4-l",
    cameraShape: "bulat",
    cameraStyle: "frameless_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.22,
    flashPosition: "samping_kanan",
    fingerprintPosition: "dalam_layar",
    sideFingerprint: true,
    portType: "micro_usb",
    audioJack: "tidak_ada",
    frameEdge: "curved",
    detectedBrand: "Samsung",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "Punggung Samsung 4 lensa terpisah.",
    rankedCandidates: [],
  };
  const backClean = sanitizeBackOnlyObservations(base, false);
  assert.equal(backClean.fingerprintPosition, "tidak_ada");
  assert.equal(backClean.sideFingerprint, null);
  assert.equal(backClean.portType, null);
  assert.equal(backClean.audioJack, null);

  const sampingModulClean = sanitizeBackOnlyObservations({ ...base, fingerprintPosition: "samping_modul" }, false);
  assert.equal(sampingModulClean.fingerprintPosition, "tidak_ada");

  const withFramePorts = sanitizeBackOnlyObservations(
    { ...base, fingerprintPosition: "samping_tombol_power", portType: "usb_c" },
    true,
  );
  assert.equal(withFramePorts.fingerprintPosition, "samping_tombol_power");
  assert.equal(withFramePorts.portType, "usb_c");

  const frontScreen = sanitizeBackOnlyObservations(
    {
      ...base,
      cameraVisible: null,
      cameraCount: 1,
      visualReasoning: "Foto menampilkan bagian depan layar penuh dengan punch-hole kamera selfie.",
    },
    false,
  );
  assert.equal(frontScreen.cameraVisible, false);
  assert.equal(frontScreen.verifierRejectedAll, true);
  assert.ok(frontScreen.mismatchExplanation?.includes("layar"));
});

test("freeModelGuesses breaks twin ties cleanly instead of falling back to alphabetical ID order", () => {
  const vivoCatalog: ModelRow[] = POPULAR_PHONE_MODELS.filter((m) => m.brand === "Vivo").map((m) => ({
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
  const vMap = new Map(vivoCatalog.map((m) => [m.id, m]));
  const vCodes = new Map(
    POPULAR_PHONE_MODELS.filter((m) => m.brand === "Vivo").map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]),
  );
  const features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "persegi_panjang",
    cameraStyle: "rectangular_island",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.25,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "curved",
    detectedBrand: "Vivo",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: "2 lensa vertikal modul kompak gelap.",
    freeModelGuesses: [
      { name: "Vivo Y15s", confidence: 0.78 },
      { name: "Vivo Y12s", confidence: 0.62 },
    ],
    verifierRan: true,
    rankedCandidates: [
      { id: "model-vivo-y12s", confidence: 0.65, verdict: "possible" },
      { id: "model-vivo-y15s", confidence: 0.65, verdict: "possible" },
    ],
  };
  const ranked = rankVisualCandidates(features, vivoCatalog, vMap, vCodes, [], [], "Vivo");
  assert.equal(ranked[0].id, "model-vivo-y15s");
});

test("isOcrCodePhysicallyCompatible rejects 1-digit OCR misread onto wrong camera count while accepting matching hardware", () => {
  const oppoA18 = oppoCatalog.find((m) => m.model_name === "A18")!;
  const oppoReno10 = oppoCatalog.find((m) => m.model_name === "Reno 10 5G")!;
  assert.ok(oppoA18);
  assert.ok(oppoReno10);

  const a18Features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    lensSizePattern: "semua_sama",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.25,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    backFinish: "matte",
    detectedBrand: "OPPO",
    detectedCode: "CPH2531",
    detectedModelName: null,
    ocrText: "Tipe: CPH2531",
    visualReasoning: null,
    rankedCandidates: [],
  };

  const wrongHit = isOcrCodePhysicallyCompatible(a18Features, oppoReno10);
  assert.equal(wrongHit.compatible, false);
  assert.ok(wrongHit.reason?.includes("lensa"));

  const rightHit = isOcrCodePhysicallyCompatible(a18Features, oppoA18);
  assert.equal(rightHit.compatible, true);
});

test("physics scoring is rotation-invariant for corner cameras and color/finish-invariant across colorways", () => {
  const oppoA18 = oppoCatalog.find((m) => m.model_name === "A18")!;
  const redmi9Model = POPULAR_PHONE_MODELS.find((m) => m.modelName === "Redmi 9")!;
  const redmi9: ModelRow = {
    id: `model-${redmi9Model.seedKey}`,
    brand: redmi9Model.brand,
    model_name: redmi9Model.modelName,
    release_year: redmi9Model.releaseYear,
    camera_count: redmi9Model.cameraCount,
    camera_layout: redmi9Model.cameraLayout,
    camera_shape: redmi9Model.cameraShape,
    camera_position: redmi9Model.cameraPosition,
    camera_module_width_ratio: redmi9Model.cameraModuleWidthRatio,
    flash_position: redmi9Model.flashPosition,
    has_back_fingerprint_sensor: redmi9Model.hasBackFingerprintSensor ? 1 : 0,
    fingerprint_position: redmi9Model.fingerprintPosition,
    correction_count: 0,
  };

  const baseA18: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    lensSizePattern: "semua_sama",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.25,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    backFinish: "matte",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: null,
    rankedCandidates: [],
  };

  const upright = evaluateModelPhysics(baseA18, oppoA18, [], []);
  const rotated90 = evaluateModelPhysics({ ...baseA18, cameraPosition: "kanan_atas" }, oppoA18, [], []);
  const glossyVariant = evaluateModelPhysics({ ...baseA18, backFinish: "glossy" }, oppoA18, [], []);

  assert.equal(upright.contradictions.length, 0);
  assert.equal(rotated90.score, upright.score, "90-degree rotated corner camera must score identically to upright");
  assert.equal(rotated90.contradictions.length, 0);
  assert.ok(Math.abs(glossyVariant.score - upright.score) <= 0.05, "different colorway finish should not distort physics score");

  const redmi9Eval = evaluateModelPhysics(
    {
      ...baseA18,
      cameraCount: 4,
      cameraLayout: "4-vertikal",
      cameraShape: "persegi_panjang",
      cameraStyle: "center_circle",
      cameraPosition: "tengah_atas",
      fingerprintPosition: "tengah_atas",
      frameEdge: "curved",
      detectedBrand: "Xiaomi / Redmi",
    },
    redmi9,
    [],
    [],
  );
  assert.equal(redmi9Eval.hardContradictions, 0);
  assert.ok(redmi9Eval.score >= 0.80, `Redmi 9 center pill-in-halo should score >= 0.80, got ${redmi9Eval.score}`);

  // Stage-2 visually confirmed 'possible' twins (OPPO A18/A38) must never be demoted below unverified mismatches
  // when a VLM describes the vertical dual-ring accent strip as slim_pill_vertical.
  const rankedA18 = rankVisualCandidates(
    {
      ...baseA18,
      cameraShape: "pil",
      cameraStyle: "slim_pill_vertical",
      lensSizePattern: "2_ring_besar",
      verifierRan: true,
      rankedCandidates: [
        { id: "model-oppo-a18", confidence: 0.65, verdict: "possible", reason: "2 ring besar vertikal cocok A18/A38" },
        { id: "model-oppo-a38", confidence: 0.65, verdict: "possible", reason: "kembar fisik A18" },
      ],
    },
    oppoCatalog,
    modelById,
    codeByModel,
    [],
    [],
    "OPPO",
  );
  assert.ok(
    ["model-oppo-a18", "model-oppo-a38"].includes(rankedA18[0].id),
    `Expected A18/A38 at rank 1, got ${rankedA18[0].id} (${rankedA18[0].score})`,
  );
  assert.ok(rankedA18[0].score >= 0.50, `Expected A18/A38 score >= 0.50, got ${rankedA18[0].score}`);

  // Layout normalization and sanitization must not map 3-lens vertical descriptions to 2-horizontal.
  assert.equal(normalizeLayout("3 vertikal dengan strip horizontal"), "3-vertikal");
  assert.equal(normalizeLayout("1 besar 2 kecil sejajar horizontal"), null);
  const sanitized3Lens = sanitizeBackOnlyObservations(
    {
      ...baseA18,
      cameraCount: 3,
      cameraLayout: "2-horizontal",
      cameraShape: "persegi_panjang",
      cameraStyle: "rectangular_island",
    },
    false,
  );
  assert.equal(sanitized3Lens.cameraLayout, null);
});

test("Infinix Hot 40i 3-ring boba camera vetoes octagonal Note 50 / Note 50 Pro even if Stage-2 guesses Note 50", () => {
  const infinixCatalog: ModelRow[] = POPULAR_PHONE_MODELS.filter((m) => m.brand === "Infinix").map((m) => ({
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
  const infMap = new Map(infinixCatalog.map((m) => [m.id, m]));
  const infCodes = new Map(
    POPULAR_PHONE_MODELS.filter((m) => m.brand === "Infinix").map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]),
  );

  // Audited hardware profile checks across Infinix and corrected models
  const note50 = infMap.get("model-infinix-note-50")!;
  const hot40i = infMap.get("model-infinix-hot-40i")!;
  const smart9 = infMap.get("model-infinix-smart-9")!;
  const note30 = infMap.get("model-infinix-note-30")!;
  assert.equal(deriveHardwareProfile(note50).cameraStyle, "octagonal_island");
  assert.equal(deriveHardwareProfile(hot40i).cameraStyle, "square_island");
  assert.equal(deriveHardwareProfile(hot40i).lensSizePattern, "3_ring_besar_segitiga");
  assert.equal(smart9.camera_count, 2);
  assert.equal(smart9.camera_layout, "2-vertikal");
  assert.equal(note30.camera_layout, "3-kotak");

  const redmi13cSpec = POPULAR_PHONE_MODELS.find((m) => m.modelName === "Redmi 13C")!;
  assert.equal(redmi13cSpec.cameraCount, 2);
  assert.equal(redmi13cSpec.cameraLayout, "2-vertikal");

  const hot40iFeatures: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-segitiga",
    cameraShape: "kotak",
    cameraStyle: "square_island",
    lensSizePattern: "3_ring_besar_segitiga",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.38,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    detectedBrand: "Infinix",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "Infinix",
    visualReasoning: "3 ring bulat besar segitiga di pulau kotak membulat.",
    verifierRan: true,
    // Even if Stage-2 mistakenly marks Note 50 / Note 50 Pro as possible, octagonal conflict must block them.
    rankedCandidates: [
      { id: "model-infinix-note-50", confidence: 0.68, verdict: "possible" },
      { id: "model-infinix-note-50-pro", confidence: 0.68, verdict: "possible" },
    ],
  };

  const ranked = rankVisualCandidates(hot40iFeatures, infinixCatalog, infMap, infCodes, [], [], "Infinix");
  assert.ok(
    ["model-infinix-hot-40i", "model-infinix-hot-40", "model-infinix-hot-40-pro", "model-infinix-smart-8", "model-infinix-gt-20-pro"].includes(ranked[0].id),
    `Expected 3-ring boba Infinix model at rank 1, got ${ranked[0].id} (${ranked[0].score})`,
  );
  assert.ok(
    !["model-infinix-note-50", "model-infinix-note-50-pro"].includes(ranked[0].id),
    `Octagonal Note 50 must NEVER beat 3-ring boba Hot 40i, got ${ranked[0].id}`,
  );
});

test("Infinix Note 40 Pro wide metallic 2x2 plate accepts tengah_atas and ranks Note 40 Pro first", () => {
  const infinixCatalog: ModelRow[] = POPULAR_PHONE_MODELS.filter((m) => m.brand === "Infinix").map((m) => ({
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
  const infMap = new Map(infinixCatalog.map((m) => [m.id, m]));
  const infCodes = new Map(
    POPULAR_PHONE_MODELS.filter((m) => m.brand === "Infinix").map((m) => [`model-${m.seedKey}`, m.codes[0]?.code ?? ""]),
  );

  const note40Pro = infMap.get("model-infinix-note-40-pro")!;
  const note40 = infMap.get("model-infinix-note-40")!;
  assert.equal(note40Pro.camera_layout, "3-kotak");
  assert.ok((note40Pro.camera_module_width_ratio ?? 0) >= 0.70);
  assert.equal(deriveHardwareProfile(note40Pro).frameEdge, "curved");
  assert.equal(deriveHardwareProfile(note40).frameEdge, "flat");
  assert.notEqual(deriveHardwareProfile(note40Pro).lensSizePattern, "3_ring_besar_segitiga");

  const features: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-kotak",
    cameraShape: "persegi_panjang",
    cameraStyle: "wide_visor",
    lensSizePattern: "2_ring_besar",
    cameraPosition: "tengah_atas",
    cameraModuleWidthRatio: 0.72,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "curved",
    backFinish: "textured",
    detectedBrand: "Infinix",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "Infinix",
    visualReasoning: "Pelat metalik lebar dengan 3 lensa grid 2x2 dan cincin Active Halo di kanan bawah, tepi melengkung.",
    verifierRan: true,
    rankedCandidates: [
      { id: "model-infinix-note-40-pro", confidence: 0.85, verdict: "strong_match", reason: "Pelat metalik lebar + Active Halo + tepi melengkung" },
      { id: "model-infinix-note-40", confidence: 0.62, verdict: "possible", reason: "Modul sama tetapi tepi datar" },
      { id: "model-infinix-note-30", confidence: 0.18, verdict: "mismatch", reason: "Tanpa cincin bulat Active Halo" },
    ],
  };

  const phys = evaluateModelPhysics(features, note40Pro, [], []);
  assert.equal(phys.hardContradictions, 0, `Expected 0 hard contradictions for wide-plate Note 40 Pro, got ${phys.contradictions.join(", ")}`);
  assert.ok(phys.score >= 0.75, `Expected Note 40 Pro physics >= 0.75, got ${phys.score}`);

  const ranked = rankVisualCandidates(features, infinixCatalog, infMap, infCodes, [], [], "Infinix");
  assert.equal(ranked[0].id, "model-infinix-note-40-pro");
  assert.ok(ranked[0].score >= 0.75, `Expected Note 40 Pro final score >= 0.75, got ${ranked[0].score}`);
});

test("Audited multi-brand catalog specs (Tecno, itel, POCO, Redmi, Realme, Vivo, Samsung) score cleanly", () => {
  const bySeed = (seedKey: string): ModelRow => {
    const m = POPULAR_PHONE_MODELS.find((item) => item.seedKey === seedKey);
    assert.ok(m, `Missing seedKey ${seedKey}`);
    return {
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
    };
  };

  // Off-center circular modules must use corner_circle, not center_circle
  assert.equal(bySeed("tecno-camon-30").camera_position, "kiri_atas");
  assert.equal(deriveHardwareProfile(bySeed("tecno-camon-30")).cameraStyle, "corner_circle");
  assert.equal(bySeed("tecno-spark-30-pro").camera_position, "kiri_atas");
  assert.equal(deriveHardwareProfile(bySeed("tecno-spark-30-pro")).cameraStyle, "corner_circle");
  assert.equal(bySeed("itel-s23-plus").camera_shape, "bulat");
  assert.equal(deriveHardwareProfile(bySeed("itel-s23-plus")).cameraStyle, "corner_circle");

  // POCO M6 Pro is frameless/top-left, not a wide visor; POCO X6 / Redmi Note 14 use 3-kotak
  assert.equal(deriveHardwareProfile(bySeed("poco-m6-pro")).cameraStyle, "frameless_rings");
  assert.equal(bySeed("poco-x6-5g").camera_layout, "3-kotak");
  assert.equal(bySeed("xiaomi-redmi-redmi-note-14").camera_layout, "3-kotak");

  // Realme C61 / Note 60 are standalone dual vertical rings, not 3-ring boba; C65/C75 are rectangular islands
  assert.equal(bySeed("realme-c61").camera_count, 2);
  assert.equal(deriveHardwareProfile(bySeed("realme-c61")).cameraStyle, "frameless_rings");
  assert.equal(deriveHardwareProfile(bySeed("realme-note-60")).twinGroup, "realme-c61-note60");
  assert.equal(deriveHardwareProfile(bySeed("realme-c75")).cameraStyle, "rectangular_island");

  // Vivo V30 rectangular Aura Light, Y100 3-vertikal, Samsung S22 contour-cut island
  assert.equal(bySeed("vivo-v30").camera_shape, "persegi_panjang");
  assert.equal(bySeed("vivo-y100").camera_count, 3);
  assert.equal(deriveHardwareProfile(bySeed("vivo-y28")).cameraStyle, "rectangular_island");
  assert.equal(deriveHardwareProfile(bySeed("samsung-galaxy-s22")).cameraStyle, "slim_pill_vertical");

  // Circular 2x2 cutouts (Redmi 14C) must not hard-contradict when VLM counts 4 visual cutouts
  const redmi14c = bySeed("xiaomi-redmi-redmi-14c");
  const eval14c = evaluateModelPhysics(
    {
      cameraVisible: true,
      cameraCount: 4,
      cameraLayout: "4-kotak",
      cameraShape: "bulat",
      cameraStyle: "center_circle",
      cameraPosition: "tengah_atas",
      cameraModuleWidthRatio: 0.58,
      flashPosition: "dalam_modul",
      fingerprintPosition: "tidak_ada",
      frameEdge: "flat",
      detectedBrand: "Xiaomi / Redmi",
      detectedCode: null,
      detectedModelName: null,
      ocrText: null,
      visualReasoning: null,
      rankedCandidates: [],
    },
    redmi14c,
    [],
    [],
  );
  assert.equal(eval14c.hardContradictions, 0);
  assert.ok(eval14c.score >= 0.80, `Expected Redmi 14C >= 0.80 with 4 visual cutouts, got ${eval14c.score}`);

  // Centered squircle (Redmi Note 14 Pro 5G) accepts VLM reporting kotak + square_island
  const note14Pro = bySeed("xiaomi-redmi-redmi-note-14-pro-5g");
  const evalNote14Pro = evaluateModelPhysics(
    {
      cameraVisible: true,
      cameraCount: 3,
      cameraLayout: "3-kotak",
      cameraShape: "kotak",
      cameraStyle: "square_island",
      cameraPosition: "tengah_atas",
      cameraModuleWidthRatio: 0.48,
      flashPosition: "dalam_modul",
      fingerprintPosition: "tidak_ada",
      frameEdge: "curved",
      detectedBrand: "Xiaomi / Redmi",
      detectedCode: null,
      detectedModelName: null,
      ocrText: null,
      visualReasoning: null,
      rankedCandidates: [],
    },
    note14Pro,
    [],
    [],
  );
  assert.equal(evalNote14Pro.hardContradictions, 0);
  assert.ok(evalNote14Pro.score >= 0.80, `Expected Redmi Note 14 Pro 5G >= 0.80 with squircle kotak, got ${evalNote14Pro.score}`);
});

test("Micro-details (MP text, Key Island, texture, exclusive colorway) break twin ties without overriding geometry", () => {
  const toRow = (seedKey: string): ModelRow => {
    const m = POPULAR_PHONE_MODELS.find((item) => item.seedKey === seedKey)!;
    assert.ok(m, `Missing seedKey ${seedKey}`);
    return {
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
    };
  };

  // 1) OPPO A38 (Glowing Gold + 50MP) separates from twin OPPO A18 (Glowing Blue, 8MP)
  const a18 = toRow("oppo-a18");
  const a38 = toRow("oppo-a38");
  const goldA38Features: Features = {
    cameraVisible: true,
    cameraCount: 2,
    cameraLayout: "2-vertikal",
    cameraShape: "pil",
    cameraStyle: "two_big_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.22,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    backFinish: "matte",
    backColor: "Glowing Gold emas berkilau",
    cameraText: "50MP",
    microDetails: "warna emas berkilau, teks 50MP",
    detectedBrand: "OPPO",
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: null,
    rankedCandidates: [],
  };
  const a38Score = evaluateModelPhysics(goldA38Features, a38, [], []).score;
  const a18Score = evaluateModelPhysics(goldA38Features, a18, [], []).score;
  assert.ok(a38Score > a18Score + 0.08, `Expected OPPO A38 (${a38Score}) to clearly beat twin A18 (${a18Score})`);

  // 2) Samsung Galaxy A15 (Yellow + Key Island) beats A14 (ribbed, no Key Island)
  const a14 = toRow("samsung-galaxy-a14");
  const a15 = toRow("samsung-galaxy-a15");
  const a15Features: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-vertikal",
    cameraShape: "pil",
    cameraStyle: "frameless_rings",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.16,
    flashPosition: "samping_kanan",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    backFinish: "glossy",
    backColor: "kuning cerah Yellow",
    microDetails: "ada tonjolan Key Island pada tombol volume dan power kanan",
    detectedBrand: "Samsung",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "SAMSUNG",
    visualReasoning: null,
    rankedCandidates: [],
  };
  const a15Eval = evaluateModelPhysics(a15Features, a15, [], []);
  const a14Eval = evaluateModelPhysics(a15Features, a14, [], []);
  assert.ok(a15Eval.score > a14Eval.score + 0.08, `Expected A15 (${a15Eval.score}) to clearly beat A14 (${a14Eval.score})`);

  // 3) Infinix Hot 40 Pro (108MP) separates from Hot 40i (50MP) and Smart 8 (13MP)
  const hot40Pro = toRow("infinix-hot-40-pro");
  const hot40i = toRow("infinix-hot-40i");
  const smart8 = toRow("infinix-smart-8");
  const hot40ProFeatures: Features = {
    cameraVisible: true,
    cameraCount: 3,
    cameraLayout: "3-segitiga",
    cameraShape: "kotak",
    cameraStyle: "square_island",
    lensSizePattern: "3_ring_besar_segitiga",
    cameraPosition: "kiri_atas",
    cameraModuleWidthRatio: 0.4,
    flashPosition: "dalam_modul",
    fingerprintPosition: "tidak_ada",
    frameEdge: "flat",
    cameraText: "108MP AI-CAM",
    microDetails: "teks kamera 108MP + titik sensor kecil di atas ring flash",
    detectedBrand: "Infinix",
    detectedCode: null,
    detectedModelName: null,
    ocrText: "Infinix",
    visualReasoning: null,
    rankedCandidates: [],
  };
  const p40 = evaluateModelPhysics(hot40ProFeatures, hot40Pro, [], []).score;
  const p40i = evaluateModelPhysics(hot40ProFeatures, hot40i, [], []).score;
  const ps8 = evaluateModelPhysics(hot40ProFeatures, smart8, [], []).score;
  assert.ok(p40 > p40i + 0.05 && p40 > ps8 + 0.05, `Expected Hot 40 Pro (${p40}) > Hot 40i (${p40i}) & Smart 8 (${ps8})`);

  // 4) Safety: exclusive color must NEVER override hard geometry/fingerprint contradictions
  const note40Pro = toRow("infinix-note-40-pro");
  const wrongGeometryWithGreenLeather = evaluateModelPhysics(
    {
      ...goldA38Features,
      cameraCount: 2,
      cameraLayout: "2-horizontal",
      cameraStyle: "slim_pill_horizontal",
      fingerprintPosition: "tengah_atas",
      backColor: "Vintage Green kulit vegan hijau tua",
      microDetails: "kulit vegan hijau tua Active Halo",
    },
    note40Pro,
    [],
    [],
  );
  assert.ok(wrongGeometryWithGreenLeather.hardContradictions >= 2);
  assert.ok(wrongGeometryWithGreenLeather.score <= 0.34);
});
