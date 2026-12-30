export type FrameEdge = "flat" | "curved";

export type CameraStyle =
  | "two_big_rings"
  | "slim_pill_horizontal"
  | "slim_pill_vertical"
  | "frameless_rings"
  | "square_island"
  | "rectangular_island"
  | "center_circle"
  | "wide_visor";

export type VerifierVerdict = "strong_match" | "possible" | "mismatch";

export type ModelRow = {
  id: string;
  brand: string;
  model_name: string;
  release_year?: number | null;
  camera_count: number;
  camera_layout: string | null;
  camera_shape: string | null;
  camera_position: string | null;
  camera_module_width_ratio: number | null;
  flash_position: string | null;
  has_back_fingerprint_sensor: number;
  fingerprint_position: string | null;
  correction_count: number;
};

export type AiCandidateGuess = {
  id: string;
  confidence: number;
  verdict?: VerifierVerdict;
  reason?: string;
};

export type FreeModelGuess = {
  name: string;
  confidence: number;
  reason?: string;
};

export type Features = {
  cameraVisible?: boolean | null;
  cameraCount: number | null;
  cameraLayout: string | null;
  cameraShape: string | null;
  cameraStyle?: CameraStyle | null;
  cameraPosition: string | null;
  cameraModuleWidthRatio: number | null;
  flashPosition: string | null;
  fingerprintPosition: string | null;
  frameEdge?: FrameEdge | null;
  backDesign?: string | null;
  detectedBrand: string | null;
  detectedCode: string | null;
  detectedModelName: string | null;
  ocrText: string | null;
  visualReasoning: string | null;
  freeModelGuesses?: FreeModelGuess[];
  rankedCandidates: AiCandidateGuess[];
  verifierRan?: boolean;
  verifierRejectedAll?: boolean;
  mismatchExplanation?: string | null;
};

export type ConfusionRow = {
  wrong_model_id: string;
  correct_model_id: string;
  wrong_count: number;
  last_camera_features: string | null;
};

export type CorrectionRow = {
  wrong_model_id: string | null;
  correct_model_id: string;
  camera_features: string | null;
};

export type HardwareProfile = {
  frameEdge: FrameEdge;
  cameraStyle: CameraStyle;
  summaryId: string;
};

export type PhysicsEvaluation = {
  score: number;
  maxAllowedScore: number;
  hardContradictions: number;
  contradictions: string[];
  matchedCues: string[];
};

export type RankedCandidate = {
  id: string;
  brand: string;
  model_name: string;
  code: string;
  score: number;
  hardContradictions: number;
  contradictions: string[];
  reason?: string;
};

const REAR_FP_POSITIONS = new Set([
  "tengah_atas",
  "tengah_punggung",
  "samping_modul",
  "dalam_modul_kamera",
]);

const REAR_CENTER_FP = new Set(["tengah_atas", "tengah_punggung"]);

export function hasBackFingerprint(position: string | null | undefined): boolean | null {
  if (!position) return null;
  const clean = position.trim().toLowerCase();
  if (!clean || clean === "unknown" || clean === "tidak_terlihat" || clean === "cropped" || clean === "obscured") {
    return null;
  }
  if (clean === "tidak_ada") return false;
  if (REAR_FP_POSITIONS.has(clean)) return true;
  return null;
}

function shapeLabel(shape: string | null) {
  if (!shape) return "-";
  return shape.replaceAll("_", " ");
}

function styleLabel(style: CameraStyle) {
  switch (style) {
    case "two_big_rings":
      return "2 ring lensa besar vertikal";
    case "slim_pill_horizontal":
      return "modul pil horizontal kecil";
    case "slim_pill_vertical":
      return "modul pil vertikal ramping";
    case "frameless_rings":
      return "lensa terpisah tanpa pulau modul";
    case "square_island":
      return "pulau modul kotak";
    case "rectangular_island":
      return "pulau modul persegi panjang";
    case "center_circle":
      return "modul lingkaran besar di tengah";
    case "wide_visor":
      return "panel kamera hitam lebar";
  }
}

export function layoutOrientation(layout: string | null) {
  if (!layout) return null;
  const lower = layout.toLowerCase();
  if (lower.includes("horiz") || lower.includes("sejajar")) return "horizontal";
  if (lower.includes("vert")) return "vertikal";
  if (lower.includes("diag")) return "diagonal";
  if (lower.includes("segitiga") || lower.includes("tri")) return "segitiga";
  if (lower.includes("kotak") || lower.includes("grid")) return "kotak";
  if (lower.includes("tunggal") || lower.includes("single")) return "tunggal";
  return lower;
}

/**
 * Derives realistic physical body-edge and camera-module design cues from model metadata.
 * Used both for hard physics scoring and rich Stage-2 visual cross-verification descriptions.
 */
export function deriveHardwareProfile(model: ModelRow): HardwareProfile {
  const brand = model.brand.toLowerCase();
  const name = model.model_name.toLowerCase();
  const year = model.release_year ?? 2021;
  const hasRearFp = Boolean(model.has_back_fingerprint_sensor || (model.fingerprint_position && model.fingerprint_position !== "tidak_ada"));

  // Frame edge: curved 3D backs dominated 2016-2021 & rear-fingerprint devices; flat boxy frames dominate 2022+.
  let frameEdge: FrameEdge = "curved";
  if (brand.includes("iphone")) {
    frameEdge = year >= 2020 ? "flat" : "curved";
  } else if (brand.includes("oppo")) {
    const flatOppo = /^(a17|a17k|a18|a38|a57|a58|a60|a77s|a78|a3$|a3x|reno 7|reno 8|reno 11 f)/i.test(name);
    frameEdge = flatOppo || (year >= 2022 && !hasRearFp && !name.includes("reno 10")) ? "flat" : "curved";
  } else if (brand.includes("vivo")) {
    frameEdge = year >= 2022 && !hasRearFp ? "flat" : "curved";
  } else if (brand.includes("samsung")) {
    const flatSamsung = /^(galaxy a05|galaxy a06|galaxy a14|galaxy a15|galaxy a16|galaxy a24|galaxy a25|galaxy a34|galaxy a35|galaxy a54|galaxy a55)/i.test(name);
    frameEdge = flatSamsung ? "flat" : "curved";
  } else if (brand.includes("realme") || brand.includes("infinix") || brand.includes("tecno") || brand.includes("itel")) {
    frameEdge = year >= 2022 && !hasRearFp ? "flat" : "curved";
  } else if (brand.includes("xiaomi") || brand.includes("redmi") || brand.includes("poco")) {
    frameEdge = year >= 2022 && !hasRearFp && !name.includes("note 11") ? "flat" : "curved";
  } else {
    frameEdge = year >= 2023 && !hasRearFp ? "flat" : "curved";
  }

  // Camera module visual style: distinguish visually unmistakable designs!
  let cameraStyle: CameraStyle = "rectangular_island";
  const widthRatio = model.camera_module_width_ratio ?? 0.25;
  const shape = model.camera_shape ?? "persegi_panjang";
  const ori = layoutOrientation(model.camera_layout);

  if (brand.includes("poco") && widthRatio >= 0.7) {
    cameraStyle = "wide_visor";
  } else if (shape === "bulat" && (model.camera_position === "tengah_atas" || widthRatio >= 0.34)) {
    cameraStyle = "center_circle";
  } else if (
    brand.includes("samsung") &&
    year >= 2022 &&
    shape === "pil" &&
    model.flash_position === "samping_kanan"
  ) {
    cameraStyle = "frameless_rings";
  } else if (
    (brand.includes("xiaomi") || brand.includes("redmi")) &&
    /^(redmi 12$|redmi 13$)/i.test(name)
  ) {
    cameraStyle = "frameless_rings";
  } else if (
    brand.includes("realme") &&
    /^c33$/i.test(name)
  ) {
    cameraStyle = "frameless_rings";
  } else if (
    brand.includes("oppo") &&
    /^(a17|a18|a38|a57|a58|a60|a77s|a78|a3$|a3x|reno 8 t)/i.test(name)
  ) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("realme") && /^(c55|c67)$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("vivo") && /^(y16|y17s|y18|y19s|y27|y28)$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (shape === "kotak") {
    cameraStyle = "square_island";
  } else if (shape === "pil" && ori === "horizontal") {
    cameraStyle = "slim_pill_horizontal";
  } else if (shape === "pil") {
    cameraStyle = "slim_pill_vertical";
  } else if (shape === "bulat") {
    cameraStyle = "center_circle";
  } else {
    cameraStyle = "rectangular_island";
  }

  const fpDesc = hasRearFp
    ? `ADA sidik jari belakang (${shapeLabel(model.fingerprint_position ?? "tengah_atas")})`
    : "TIDAK ADA sidik jari belakang";
  const edgeDesc = frameEdge === "flat" ? "bodi kotak pinggir rata (flat edge)" : "bodi belakang melengkung (curved)";

  const summaryId = `${model.id} | ${model.brand} ${model.model_name}${year ? ` (${year})` : ""} | ${edgeDesc} | ${model.camera_count} lensa ${model.camera_layout ?? ""}, ${styleLabel(cameraStyle)} di ${shapeLabel(model.camera_position)} | flash ${shapeLabel(model.flash_position)} | ${fpDesc}`;

  return { frameEdge, cameraStyle, summaryId };
}

export function normalizeCode(value: unknown) {
  return (
    String(value ?? "")
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 40) || null
  );
}

export function normalizeText(value: unknown) {
  const text = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return text || null;
}

export function normalizeFrameEdge(value: unknown): FrameEdge | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("flat") || text.includes("boxy") || text.includes("kotak") || text.includes("rata") || text.includes("datar")) {
    return "flat";
  }
  if (text.includes("curv") || text.includes("round") || text.includes("lengkung") || text.includes("bulat")) {
    return "curved";
  }
  return null;
}

export function normalizeCameraStyle(value: unknown): CameraStyle | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("two_big") || text.includes("dual_big") || text.includes("big_ring")) return "two_big_rings";
  if (text.includes("frameless") || text.includes("separate") || text.includes("no_island") || text.includes("tanpa_pulau")) {
    return "frameless_rings";
  }
  if (text.includes("visor") || text.includes("wide")) return "wide_visor";
  if (text.includes("center_circle") || text.includes("circular") || text.includes("lingkaran")) return "center_circle";
  if (text.includes("pill_horiz") || text.includes("horizontal_pill")) return "slim_pill_horizontal";
  if (text.includes("pill_vert") || text.includes("vertical_pill") || text.includes("slim_pill")) return "slim_pill_vertical";
  if (text.includes("square")) return "square_island";
  if (text.includes("rect")) return "rectangular_island";
  return null;
}

export function normalizeShape(value: unknown) {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("square") || text.includes("kotak")) return "kotak";
  if (text.includes("rect") || text.includes("persegi")) return "persegi_panjang";
  if (text.includes("circle") || text.includes("round") || text.includes("bulat")) return "bulat";
  if (text.includes("pill") || text.includes("oval") || text.includes("pil")) return "pil";
  return text;
}

export function normalizePosition(value: unknown) {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("top_left") || text.includes("left") || text.includes("kiri")) return "kiri_atas";
  if (text.includes("top_right") || text.includes("right") || text.includes("kanan")) return "kanan_atas";
  if (text.includes("top_center") || text.includes("tengah_atas")) return "tengah_atas";
  if (text.includes("center") || text.includes("middle") || text.includes("tengah")) return "tengah";
  return text;
}

export function normalizeFlash(value: unknown) {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("inside") || text.includes("dalam")) return "dalam_modul";
  if (text.includes("right") || text.includes("samping_kanan") || text === "beside_module") return "samping_kanan";
  if (text.includes("left") || text.includes("samping_kiri")) return "samping_kiri";
  if (text.includes("above") || text.includes("atas")) return "atas_modul";
  if (text.includes("below") || text.includes("bawah")) return "bawah_modul";
  return text;
}

export function normalizeFingerprint(value: unknown) {
  const text = normalizeText(value);
  if (
    !text ||
    text === "null" ||
    text === "unknown" ||
    text === "tidak_terlihat" ||
    text === "obscured" ||
    text.includes("cropped")
  ) {
    return null;
  }
  if (text.includes("none") || text.includes("tidak") || text === "no" || text.includes("side") || text.includes("screen")) {
    return "tidak_ada";
  }
  if (text.includes("inside") || text.includes("dalam_modul") || text.includes("camera_island")) {
    return "dalam_modul_kamera";
  }
  if (text.includes("top_center") || text.includes("tengah_atas") || text.includes("upper") || text.includes("rear_center")) {
    return "tengah_atas";
  }
  if (text.includes("back_center") || text.includes("tengah_punggung") || text.includes("center") || text === "tengah") {
    return "tengah_punggung";
  }
  if (text.includes("beside") || text.includes("samping")) return "samping_modul";
  return text;
}

export function normalizeLayout(value: unknown) {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("single") || text.includes("tunggal")) return "1-tunggal";
  if (text.includes("diag")) return "2-diagonal";
  if (text.includes("horiz") || text.includes("sejajar")) return "2-horizontal";
  if (text.includes("triangle") || text.includes("segitiga")) return "3-segitiga";
  if (text.includes("vertical") || text.includes("vertikal")) {
    return text.includes("3") ? "3-vertikal" : text.includes("4") ? "4-vertikal" : "2-vertikal";
  }
  if (text.includes("grid") || text.includes("square") || text.includes("kotak")) {
    return text.includes("3") ? "3-kotak" : "4-kotak";
  }
  return text.replaceAll("_", "-");
}

function cameraStylesCompatible(actual: CameraStyle, expected: CameraStyle): "exact" | "close" | "conflict" {
  if (actual === expected) return "exact";
  const closePairs: [CameraStyle, CameraStyle][] = [
    ["two_big_rings", "rectangular_island"],
    ["two_big_rings", "frameless_rings"],
    ["square_island", "rectangular_island"],
    ["slim_pill_vertical", "rectangular_island"],
    ["slim_pill_vertical", "frameless_rings"],
  ];
  if (closePairs.some(([a, b]) => (a === actual && b === expected) || (b === actual && a === expected))) {
    return "close";
  }
  return "conflict";
}

function featuresSimilar(a: Features, bRaw: string | null) {
  if (!bRaw) return false;
  try {
    const parsed = JSON.parse(bRaw) as Partial<Features>;
    let matches = 0;
    let compared = 0;
    const check = (x: unknown, y: unknown) => {
      if (x === null || x === undefined || y === null || y === undefined) return;
      compared++;
      if (String(x) === String(y)) matches++;
    };
    check(a.cameraCount, parsed.cameraCount);
    check(a.cameraShape, parsed.cameraShape);
    check(a.cameraPosition, parsed.cameraPosition);
    check(hasBackFingerprint(a.fingerprintPosition), hasBackFingerprint(parsed.fingerprintPosition));
    return compared >= 2 && matches / compared >= 0.65;
  } catch {
    return false;
  }
}

export function evaluateModelPhysics(
  features: Features,
  model: ModelRow,
  confusions: ConfusionRow[],
  corrections: CorrectionRow[],
): PhysicsEvaluation {
  const hw = deriveHardwareProfile(model);
  let earned = 0;
  let totalWeight = 0;
  let penalty = 0;
  let hardContradictions = 0;
  let maxAllowedScore = 0.90;
  const contradictions: string[] = [];
  const matchedCues: string[] = [];

  // 1. Back fingerprint sensor presence and position (hardest physical discriminator).
  const expectedFp = model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
  const actualHasFp = hasBackFingerprint(features.fingerprintPosition);
  const expectedHasFp = hasBackFingerprint(expectedFp);
  if (actualHasFp !== null && expectedHasFp !== null) {
    totalWeight += 0.25;
    if (actualHasFp && !expectedHasFp) {
      hardContradictions += 1;
      penalty += 0.42;
      maxAllowedScore = Math.min(maxAllowedScore, 0.34);
      contradictions.push("katalog tanpa sidik jari belakang");
    } else if (!actualHasFp && expectedHasFp) {
      hardContradictions += 1;
      penalty += 0.34;
      maxAllowedScore = Math.min(maxAllowedScore, 0.40);
      contradictions.push("katalog punya sidik jari belakang");
    } else if (!actualHasFp && !expectedHasFp) {
      earned += 0.25;
      matchedCues.push("tanpa sidik jari belakang");
    } else {
      const actualFp = features.fingerprintPosition!;
      if (actualFp === expectedFp) {
        earned += 0.25;
        matchedCues.push("sidik jari belakang cocok");
      } else if (REAR_CENTER_FP.has(actualFp) && REAR_CENTER_FP.has(expectedFp)) {
        earned += 0.24;
        matchedCues.push("sidik jari tengah belakang");
      } else {
        earned += 0.11;
        penalty += 0.09;
        maxAllowedScore = Math.min(maxAllowedScore, 0.66);
        contradictions.push(`posisi sidik jari katalog ${shapeLabel(expectedFp)}`);
      }
    }
  } else {
    // Fingerprint not verified in photo -> cap confidence so we don't pretend to be 85% sure!
    maxAllowedScore = Math.min(maxAllowedScore, 0.72);
  }

  // 2. Body frame edge (flat boxy modern vs curved rounded body).
  if (features.frameEdge) {
    totalWeight += 0.14;
    if (features.frameEdge === hw.frameEdge) {
      earned += 0.14;
      matchedCues.push(hw.frameEdge === "flat" ? "bodi rata" : "bodi melengkung");
    } else {
      hardContradictions += 1;
      penalty += 0.24;
      maxAllowedScore = Math.min(maxAllowedScore, 0.46);
      contradictions.push(
        hw.frameEdge === "flat" ? "bodi katalog kotak rata, bukan melengkung" : "bodi katalog melengkung, bukan kotak rata",
      );
    }
  }

  // 3. Detailed camera visual style (two_big_rings vs slim_pill_horizontal vs frameless_rings vs square_island vs center_circle).
  if (features.cameraVisible !== false && features.cameraStyle) {
    totalWeight += 0.17;
    const compat = cameraStylesCompatible(features.cameraStyle, hw.cameraStyle);
    if (compat === "exact") {
      earned += 0.17;
      matchedCues.push(styleLabel(hw.cameraStyle));
    } else if (compat === "close") {
      earned += 0.08;
      penalty += 0.06;
      maxAllowedScore = Math.min(maxAllowedScore, 0.72);
    } else {
      hardContradictions += 1;
      penalty += 0.26;
      maxAllowedScore = Math.min(maxAllowedScore, 0.44);
      contradictions.push(`gaya kamera katalog ${styleLabel(hw.cameraStyle)}`);
    }
  }

  // 4. Camera module shape.
  if (features.cameraVisible !== false && features.cameraShape && model.camera_shape) {
    totalWeight += 0.13;
    if (features.cameraShape === model.camera_shape) {
      earned += 0.13;
      matchedCues.push(`modul ${shapeLabel(model.camera_shape)}`);
    } else if (
      (features.cameraShape === "kotak" && model.camera_shape === "persegi_panjang") ||
      (features.cameraShape === "persegi_panjang" && model.camera_shape === "kotak")
    ) {
      earned += 0.07;
      penalty += 0.05;
      maxAllowedScore = Math.min(maxAllowedScore, 0.74);
    } else {
      penalty += 0.18;
      maxAllowedScore = Math.min(maxAllowedScore, 0.52);
      contradictions.push(`modul katalog ${shapeLabel(model.camera_shape)}, bukan ${shapeLabel(features.cameraShape)}`);
    }
  }

  // 5. Camera lens count.
  if (features.cameraVisible !== false && features.cameraCount !== null && model.camera_count > 0) {
    totalWeight += 0.12;
    const diff = Math.abs(features.cameraCount - model.camera_count);
    if (diff === 0) {
      earned += 0.12;
      matchedCues.push(`${model.camera_count} lensa`);
    } else if (diff === 1) {
      earned += 0.04;
      penalty += 0.10;
      maxAllowedScore = Math.min(maxAllowedScore, 0.64);
      contradictions.push(`katalog ${model.camera_count} lensa (terlihat ${features.cameraCount})`);
    } else {
      hardContradictions += 1;
      penalty += 0.24;
      maxAllowedScore = Math.min(maxAllowedScore, 0.42);
      contradictions.push(`jumlah lensa beda (${model.camera_count} vs ${features.cameraCount})`);
    }
  }

  // 6. Camera orientation & layout (horizontal vs vertical is a hard visual mismatch!).
  if (features.cameraVisible !== false && features.cameraLayout && model.camera_layout) {
    totalWeight += 0.09;
    const actualOri = layoutOrientation(features.cameraLayout);
    const expectedOri = layoutOrientation(model.camera_layout);
    if (features.cameraLayout === model.camera_layout || (actualOri && actualOri === expectedOri)) {
      earned += 0.09;
      matchedCues.push(`susunan ${model.camera_layout.replace("-", " ")}`);
    } else if (
      (actualOri === "horizontal" && expectedOri === "vertikal") ||
      (actualOri === "vertikal" && expectedOri === "horizontal")
    ) {
      hardContradictions += 1;
      penalty += 0.25;
      maxAllowedScore = Math.min(maxAllowedScore, 0.45);
      contradictions.push(`arah kamera katalog ${expectedOri}, bukan ${actualOri}`);
    } else {
      earned += 0.02;
      penalty += 0.10;
      maxAllowedScore = Math.min(maxAllowedScore, 0.66);
      contradictions.push(`susunan lensa katalog ${model.camera_layout.replace("-", " ")}`);
    }
  }

  // 7. Camera position.
  if (features.cameraVisible !== false && features.cameraPosition && model.camera_position) {
    totalWeight += 0.06;
    if (features.cameraPosition === model.camera_position) {
      earned += 0.06;
    } else if (
      (features.cameraPosition === "tengah_atas" && model.camera_position === "tengah") ||
      (features.cameraPosition === "tengah" && model.camera_position === "tengah_atas")
    ) {
      earned += 0.05;
    } else {
      penalty += 0.14;
      maxAllowedScore = Math.min(maxAllowedScore, 0.58);
      contradictions.push(`posisi kamera katalog ${shapeLabel(model.camera_position)}`);
    }
  }

  // 8. Flash position & width ratio.
  if (features.cameraVisible !== false && features.flashPosition && model.flash_position) {
    totalWeight += 0.02;
    if (features.flashPosition === model.flash_position) earned += 0.02;
  }
  if (features.cameraVisible !== false && features.cameraModuleWidthRatio !== null && model.camera_module_width_ratio !== null) {
    totalWeight += 0.02;
    const similarity = Math.max(0, 1 - Math.abs(features.cameraModuleWidthRatio - model.camera_module_width_ratio) / 0.35);
    earned += 0.02 * similarity;
  }

  if (features.cameraVisible === false) {
    maxAllowedScore = Math.min(maxAllowedScore, 0.48);
  }
  if (totalWeight < 0.35) {
    maxAllowedScore = Math.min(maxAllowedScore, 0.56);
  }

  let base = totalWeight > 0 ? earned / totalWeight : 0.32;
  base -= penalty;

  for (const pair of confusions) {
    const similar = !pair.last_camera_features || featuresSimilar(features, pair.last_camera_features);
    const factor = Math.min(0.16, pair.wrong_count * (similar ? 0.04 : 0.015));
    if (pair.wrong_model_id === model.id) base -= factor;
    if (pair.correct_model_id === model.id && hardContradictions === 0) base += factor;
  }

  for (const correction of corrections) {
    if (!featuresSimilar(features, correction.camera_features)) continue;
    if (correction.wrong_model_id === model.id) base -= 0.06;
    if (correction.correct_model_id === model.id && hardContradictions === 0) base += 0.08;
  }

  if (model.correction_count > 0 && hardContradictions === 0) {
    base += Math.min(0.03, model.correction_count * 0.008);
  }

  const finalScore = Number(Math.max(0.05, Math.min(maxAllowedScore, base)).toFixed(3));
  return {
    score: finalScore,
    maxAllowedScore,
    hardContradictions,
    contradictions,
    matchedCues,
  };
}

export function rankVisualCandidates(
  features: Features,
  poolModels: ModelRow[],
  modelById: Map<string, ModelRow>,
  codeByModel: Map<string, string>,
  confusions: ConfusionRow[],
  corrections: CorrectionRow[],
  brandHint: string | null,
): RankedCandidate[] {
  const aiGuessMap = new Map<string, AiCandidateGuess>();
  for (const guess of features.rankedCandidates) {
    if (modelById.has(guess.id)) aiGuessMap.set(guess.id, guess);
  }

  const candidateModels = [...poolModels];
  if (!brandHint) {
    const seen = new Set(candidateModels.map((m) => m.id));
    for (const guess of features.rankedCandidates) {
      const m = modelById.get(guess.id);
      if (m && !seen.has(m.id)) {
        candidateModels.push(m);
        seen.add(m.id);
      }
    }
  }

  const ranked: RankedCandidate[] = candidateModels.map((model) => {
    const physics = evaluateModelPhysics(features, model, confusions, corrections);
    const aiGuess = aiGuessMap.get(model.id);

    let effectiveCap = physics.maxAllowedScore;
    let hardCount = physics.hardContradictions;
    const contradictions = [...physics.contradictions];

    if (features.verifierRejectedAll) {
      effectiveCap = Math.min(effectiveCap, 0.44);
    }

    let fusedScore: number;
    if (aiGuess) {
      if (aiGuess.verdict === "mismatch") {
        hardCount += 1;
        effectiveCap = Math.min(effectiveCap, 0.30);
        contradictions.unshift(aiGuess.reason ?? "kamera & bodi tidak cocok di verifikasi visual");
        fusedScore = Math.min(effectiveCap, physics.score * 0.45);
      } else if (physics.hardContradictions > 0) {
        // Hard physics veto: LLM guess cannot override a physical contradiction.
        const cappedAi = Math.min(aiGuess.confidence, effectiveCap);
        fusedScore = Math.min(effectiveCap, physics.score * 0.8 + cappedAi * 0.2);
      } else if (physics.contradictions.length > 0) {
        fusedScore = Math.min(effectiveCap, physics.score * 0.65 + aiGuess.confidence * 0.35);
      } else if (aiGuess.verdict === "strong_match") {
        fusedScore = Math.min(Math.min(0.90, effectiveCap), aiGuess.confidence * 0.60 + physics.score * 0.40);
      } else if (aiGuess.verdict === "possible") {
        effectiveCap = Math.min(effectiveCap, 0.66);
        fusedScore = Math.min(effectiveCap, aiGuess.confidence * 0.50 + physics.score * 0.50);
      } else {
        fusedScore = Math.min(Math.min(0.84, effectiveCap), aiGuess.confidence * 0.50 + physics.score * 0.50);
      }
    } else {
      // Without Stage-2 visual verification endorsement, coarse tag match alone cannot claim > 68% certainty!
      const unverifiedCap = features.verifierRan ? Math.min(effectiveCap, 0.52) : Math.min(effectiveCap, 0.68);
      fusedScore = Math.min(unverifiedCap, physics.score * 0.82);
    }

    const rounded = Number(Math.max(0.05, Math.min(effectiveCap, fusedScore)).toFixed(3));

    let reason: string | undefined;
    if (contradictions.length > 0) {
      reason = `Beda ciri: ${contradictions.slice(0, 2).join(", ")}`;
    } else if (aiGuess?.reason) {
      reason = aiGuess.reason;
    } else if (physics.matchedCues.length > 0) {
      reason = `Cocok: ${physics.matchedCues.slice(0, 3).join(", ")}`;
    }

    return {
      id: model.id,
      brand: model.brand,
      model_name: model.model_name,
      code: codeByModel.get(model.id) ?? "",
      score: rounded,
      hardContradictions: hardCount,
      contradictions,
      reason,
    };
  });

  ranked.sort((a, b) => {
    if (a.hardContradictions !== b.hardContradictions) {
      return a.hardContradictions - b.hardContradictions;
    }
    if (b.score !== a.score) return b.score - a.score;
    return a.contradictions.length - b.contradictions.length;
  });

  // Ambiguity calibration: if 3+ models are nearly tied without a strong Stage-2 distinction, stay honestly <= 0.64.
  const top4 = ranked.slice(0, 4);
  if (top4.length >= 3) {
    const topAi = aiGuessMap.get(top4[0].id);
    const hasStrongDistinction = topAi?.verdict === "strong_match" && top4[0].score - top4[1].score >= 0.08;
    if (!hasStrongDistinction && top4[0].score - top4[2].score < 0.05 && top4[0].score > 0.64) {
      const scale = 0.64 / top4[0].score;
      for (const item of top4) {
        item.score = Number(Math.max(0.05, item.score * scale).toFixed(3));
      }
    }
  }

  return top4;
}
