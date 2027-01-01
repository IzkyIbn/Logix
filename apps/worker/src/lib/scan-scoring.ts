import { getModelMicroCue, scoreMicroDetailTieBreaker } from "./ai-skills/micro-details-guide";

export type FrameEdge = "flat" | "curved";

export type PortType = "usb_c" | "micro_usb" | "lightning";

export type AudioJackPosition = "bawah" | "atas" | "tidak_ada";

export type FingerprintType = "belakang" | "samping" | "dalam_layar" | "tidak_ada";

export type BackFinish = "glossy" | "matte" | "glass" | "textured";

export type LensSizePattern =
  | "tunggal"
  | "semua_sama"
  | "1_besar_lainnya_kecil"
  | "2_ring_besar"
  | "3_ring_besar_segitiga";

export type CameraStyle =
  | "two_big_rings"
  | "slim_pill_horizontal"
  | "slim_pill_vertical"
  | "frameless_rings"
  | "square_island"
  | "octagonal_island"
  | "rectangular_island"
  | "center_circle"
  | "corner_circle"
  | "wide_visor";

export type VerifierVerdict = "strong_match" | "possible" | "mismatch";

export type ModificationSignals = {
  hasCase: boolean;
  hasSkinOrSticker: boolean;
  possibleAftermarketBack: boolean;
  note?: string | null;
};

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
  lensSizePattern?: LensSizePattern | null;
  cameraPosition: string | null;
  cameraModuleWidthRatio: number | null;
  flashPosition: string | null;
  cameraText?: string | null;
  fingerprintPosition: string | null;
  sideFingerprint?: boolean | null;
  portType?: PortType | null;
  audioJack?: AudioJackPosition | null;
  frameEdge?: FrameEdge | null;
  backFinish?: BackFinish | null;
  backColor?: string | null;
  backDesign?: string | null;
  microDetails?: string | null;
  modifications?: ModificationSignals | null;
  detectedBrand: string | null;
  detectedCode: string | null;
  codeConsensus?: "confirmed" | "primary_only" | "secondary_only" | "conflict";
  secondaryDetectedCode?: string | null;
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
  lensSizePattern: LensSizePattern;
  portType: PortType;
  audioJack: AudioJackPosition;
  fingerprintType: FingerprintType;
  sideFingerprint: boolean;
  backFinish: BackFinish;
  twinGroup: string | null;
  distinguisher: string;
  summaryId: string;
};

export type PhysicsEvaluation = {
  score: number;
  maxAllowedScore: number;
  hardContradictions: number;
  contradictions: string[];
  matchedCues: string[];
  microDetailDelta: number;
};

export type RankedCandidate = {
  id: string;
  brand: string;
  model_name: string;
  code: string;
  score: number;
  hardContradictions: number;
  contradictions: string[];
  twinGroup: string | null;
  reason?: string;
};

export type ScanCertainty = {
  status: "exact_code" | "confident" | "uncertain";
  uncertainReason: string | null;
  twinModels: string[];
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
  if (
    clean === "tidak_ada" ||
    clean === "samping_tombol_power" ||
    clean === "side" ||
    clean === "dalam_layar" ||
    clean === "di_layar" ||
    clean === "in_display"
  ) {
    return false;
  }
  if (REAR_FP_POSITIONS.has(clean)) return true;
  return null;
}

export function fingerprintTypeLabel(type: FingerprintType) {
  if (type === "belakang") return "punggung belakang";
  if (type === "samping") return "tombol power samping";
  if (type === "dalam_layar") return "di layar (in-display)";
  return "tanpa sidik jari";
}

function shapeLabel(shape: string | null) {
  if (!shape) return "-";
  return shape.replaceAll("_", " ");
}

export function portLabel(port: PortType) {
  if (port === "usb_c") return "USB-C";
  if (port === "micro_usb") return "Micro-USB";
  return "Lightning";
}

export function audioJackLabel(jack: AudioJackPosition) {
  if (jack === "bawah") return "jack 3.5mm di bawah";
  if (jack === "atas") return "jack 3.5mm di atas";
  return "tanpa jack 3.5mm";
}

export function styleLabel(style: CameraStyle) {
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
    case "octagonal_island":
      return "pulau modul segi delapan metalik";
    case "rectangular_island":
      return "pulau modul persegi panjang";
    case "center_circle":
      return "modul lingkaran besar di tengah";
    case "corner_circle":
      return "modul lingkaran besar di kiri atas";
    case "wide_visor":
      return "panel kamera hitam lebar";
  }
}

export function lensPatternLabel(pattern: LensSizePattern) {
  switch (pattern) {
    case "tunggal":
      return "1 lensa tunggal";
    case "semua_sama":
      return "ukuran lensa seragam";
    case "1_besar_lainnya_kecil":
      return "1 lensa utama besar + lensa pendamping kecil";
    case "2_ring_besar":
      return "2 ring lingkaran besar";
    case "3_ring_besar_segitiga":
      return "3 ring bulat besar segitiga";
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

export function deriveHardwareProfile(model: ModelRow): HardwareProfile {
  const brand = model.brand.toLowerCase();
  const name = model.model_name.toLowerCase();
  const year = model.release_year ?? 2021;
  const hasRearFp = Boolean(
    model.has_back_fingerprint_sensor || (model.fingerprint_position && model.fingerprint_position !== "tidak_ada"),
  );

  let frameEdge: FrameEdge = "curved";
  if (brand.includes("iphone")) {
    frameEdge = year >= 2020 && !/^se\b/i.test(name) ? "flat" : "curved";
  } else if (brand.includes("oppo")) {
    const flatOppo = /^(a17|a17k|a18|a38|a57|a58|a60|a77s|a78|a79|a3$|a3x|a3 pro|a5 pro|reno 7|reno 8|reno 11 f|reno 12 f|reno 13)/i.test(name);
    frameEdge =
      flatOppo ||
      (year >= 2022 &&
        !hasRearFp &&
        !name.includes("reno 10") &&
        !name.includes("reno 11 5g") &&
        !name.includes("reno 12 5g") &&
        !name.includes("a96") &&
        !name.includes("a76"))
        ? "flat"
        : "curved";
  } else if (brand.includes("vivo") || brand.includes("iqoo")) {
    const curvedVivo = /^(v27|v29|v30|v30e|v40$|v50)/i.test(name);
    frameEdge = year >= 2022 && !hasRearFp && !curvedVivo ? "flat" : "curved";
  } else if (brand.includes("samsung")) {
    const flatSamsung = /^(galaxy a05|galaxy a06|galaxy a14|galaxy a15|galaxy a16|galaxy a24|galaxy a25|galaxy a26|galaxy a34|galaxy a35|galaxy a36|galaxy a54|galaxy a55|galaxy a56|galaxy m14|galaxy m15|galaxy m34|galaxy m54|galaxy s22|galaxy s23|galaxy s24|galaxy s25)/i.test(name);
    frameEdge = flatSamsung ? "flat" : "curved";
  } else if (brand.includes("realme") || brand.includes("infinix") || brand.includes("tecno") || brand.includes("itel")) {
    const curvedModern = /(hot 50 pro\+|note 40 pro|zero 30|spark 20 pro\+|s23\+|s25 ultra)/i.test(name);
    frameEdge = year >= 2022 && !hasRearFp && !curvedModern ? "flat" : "curved";
  } else if (brand.includes("xiaomi") || brand.includes("redmi") || brand.includes("poco")) {
    const curvedXiaomi = /(note 11$|note 11s|note 13 pro\+|note 14 pro|poco x7 5g)/i.test(name);
    frameEdge = year >= 2022 && !hasRearFp && !curvedXiaomi ? "flat" : "curved";
  } else {
    frameEdge = year >= 2023 && !hasRearFp ? "flat" : "curved";
  }

  let portType: PortType = "usb_c";
  if (brand.includes("iphone")) {
    portType = /^(15|16)/i.test(name) ? "usb_c" : "lightning";
  } else if (brand.includes("oppo")) {
    if (/^(a1k|a3s|a37|a39|a71|a83|a5s|a7|a11k|a12|a15|a15s|a16e|a16k|a17|a17k|a31|f5|f7|f9|f11|f11 pro)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("vivo")) {
    if (/^(y01|y02|y02t|y11|y12|y12s|y15|y15s|y17|y19|y20|y20s|y81|y83|y91|y91c|y93|y95|s1$|v15)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("xiaomi") || brand.includes("redmi")) {
    if (/^(redmi 4x|redmi 5a|redmi 5 plus|redmi 6|redmi 6a|redmi 7|redmi 7a|redmi s2|redmi 9a|redmi 9c|redmi 10a|redmi 12c|redmi a1|redmi a2|redmi note 5|redmi note 6 pro)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("samsung")) {
    if (/^(galaxy a01|galaxy a01 core|galaxy a02|galaxy a03|galaxy a03 core|galaxy a10|galaxy a10s|galaxy j2 prime|galaxy j4\+|galaxy j6\+|galaxy j7 prime|galaxy j7 pro)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("realme")) {
    if (/^(2|3|3 pro|5|5i|c1|c2|c3|c11|c11 2021|c12|c15|c20|c21|c21y|c25y|c30|c31|c33|narzo 50i)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("infinix")) {
    if (/^(smart 4|smart 5|smart 6|hot 8|hot 9|hot 9 play|hot 10|hot 10 play|hot 10s|hot 11 play|hot 12i|hot 20i)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (brand.includes("itel")) {
    if (/^(a60s|p40|vision 3)$/i.test(name)) {
      portType = "micro_usb";
    }
  } else if (
    (brand.includes("asus") && /^zenfone max pro/i.test(name)) ||
    (brand.includes("huawei") && /^(nova 3i|y6p)$/i.test(name)) ||
    (brand.includes("nokia") && /^c21 plus$/i.test(name)) ||
    brand.includes("polytron")
  ) {
    portType = "micro_usb";
  }

  let audioJack: AudioJackPosition = "bawah";
  if (brand.includes("iphone")) {
    audioJack = /^6s\b/i.test(name) ? "bawah" : "tidak_ada";
  } else if (
    (brand.includes("samsung") && /^(galaxy a33|galaxy a34|galaxy a35|galaxy a36|galaxy a53|galaxy a54|galaxy a55|galaxy a56|galaxy a73|galaxy m54|galaxy s20|galaxy s21|galaxy s22|galaxy s23|galaxy s24|galaxy s25)/i.test(name)) ||
    (brand.includes("oppo") && /^(a5 pro|reno 8$|reno 8 5g|reno 10|reno 11|reno 12|reno 13)/i.test(name)) ||
    ((brand.includes("vivo") || brand.includes("iqoo")) && /^(v21|v23e|v25|v27|v29|v30|v40|v50|y100|z7 5g|z9 5g)/i.test(name)) ||
    (brand.includes("poco") && /^(f3|f4|f6|x3 gt|x6 pro|x7 5g|x7 pro)/i.test(name)) ||
    ((brand.includes("xiaomi") || brand.includes("redmi")) && /^(redmi note 13 pro\+|redmi note 14 pro|xiaomi 11t|xiaomi 12 lite|xiaomi 13t|xiaomi 14t)/i.test(name)) ||
    (brand.includes("realme") && /^(c75|c75x)$/i.test(name)) ||
    (brand.includes("honor") && /^(x8|x9b)$/i.test(name)) ||
    (brand.includes("huawei") && /^nova 5t$/i.test(name)) ||
    (brand.includes("infinix") && /^(hot 50 pro\+|note 40|note 50|zero 30|gt 20 pro)/i.test(name)) ||
    (brand.includes("tecno") && /^(spark 20 pro\+|camon 30 pro)/i.test(name)) ||
    (brand.includes("itel") && /^(s23\+|s25)/i.test(name)) ||
    (brand.includes("zte") && /^nubia neo 2/i.test(name))
  ) {
    audioJack = "tidak_ada";
  } else if (brand.includes("xiaomi") || brand.includes("redmi") || brand.includes("poco")) {
    audioJack = name.includes("note 8") || name.includes("note 9") || name.includes("x3") || name.includes("redmi 9") ? "bawah" : "atas";
  } else if (brand.includes("samsung") && /^(galaxy a01|galaxy a02|galaxy a11|galaxy j2)/i.test(name)) {
    audioJack = "atas";
  }

  let fingerprintType: FingerprintType = hasRearFp ? "belakang" : "tidak_ada";
  if (!hasRearFp && !brand.includes("iphone")) {
    const noFingerprintBudget =
      (brand.includes("oppo") && /^(a1k|a3s|a37|a39|a71|a83|a16e|a16k)$/i.test(name)) ||
      (brand.includes("vivo") && /^(y01|y02|y02t|y03|y03t|y81|y91c)$/i.test(name)) ||
      (brand.includes("samsung") && /^(galaxy a01|galaxy a01 core|galaxy a02|galaxy a02s|galaxy a03|galaxy a03 core|galaxy a04|galaxy a04e|galaxy a05|galaxy a10|galaxy j2 prime|galaxy j4\+)$/i.test(name)) ||
      ((brand.includes("xiaomi") || brand.includes("redmi")) && /^(redmi 5a|redmi 6a|redmi 7a|redmi 8a|redmi 9a|redmi a1|redmi a2)$/i.test(name)) ||
      (brand.includes("realme") && /^(c1|c2|c11|c11 2021|c20|c30|narzo 50i)$/i.test(name)) ||
      (brand.includes("polytron") && /^rocket t6$/i.test(name));
    const inDisplayFp =
      (brand.includes("samsung") && /^(galaxy a30s|galaxy a31|galaxy a32|galaxy a33|galaxy a34|galaxy a35|galaxy a36|galaxy a50|galaxy a51|galaxy a52|galaxy a53|galaxy a54|galaxy a55|galaxy a56|galaxy a70|galaxy a71|galaxy a72|galaxy a73|galaxy s20|galaxy s21|galaxy s22|galaxy s23|galaxy s24|galaxy s25)/i.test(name)) ||
      (brand.includes("oppo") && /^(a74|a78|a95|reno 2f|reno 3|reno 4|reno 4f|reno 5|reno 5f|reno 6|reno 7|reno 8|reno 10|reno 11|reno 12|reno 13)/i.test(name)) ||
      ((brand.includes("vivo") || brand.includes("iqoo")) && /^(s1|v19|v20|v21|v23e|v25|v27|v29|v30|v40|v50|y100|z9 5g)/i.test(name)) ||
      ((brand.includes("xiaomi") || brand.includes("redmi")) && /^(redmi note 13$|redmi note 13 pro|redmi note 14|xiaomi 12 lite|xiaomi 13t|xiaomi 14t)/i.test(name)) ||
      (brand.includes("poco") && /^(m6 pro|x6 5g|x6 pro|x7 5g|x7 pro|f6)/i.test(name)) ||
      (brand.includes("realme") && /^8$/i.test(name)) ||
      (brand.includes("infinix") && /^(hot 50 pro|note 40|note 50|zero 30|gt 20 pro)/i.test(name)) ||
      (brand.includes("tecno") && /^(spark 20 pro\+|spark 30 pro|pova 6|camon 20|camon 30)/i.test(name)) ||
      (brand.includes("itel") && /^(s23\+|s25)/i.test(name)) ||
      (brand.includes("honor") && /^x9b$/i.test(name)) ||
      (brand.includes("asus") && /^rog phone/i.test(name));
    if (inDisplayFp) {
      fingerprintType = "dalam_layar";
    } else if (noFingerprintBudget) {
      fingerprintType = "tidak_ada";
    } else {
      fingerprintType = "samping";
    }
  }
  const sideFingerprint = fingerprintType === "samping";

  let cameraStyle: CameraStyle = "rectangular_island";
  const widthRatio = model.camera_module_width_ratio ?? 0.25;
  const shape = model.camera_shape ?? "persegi_panjang";
  const ori = layoutOrientation(model.camera_layout);

  if (brand.includes("poco") && widthRatio >= 0.7) {
    cameraStyle = "wide_visor";
  } else if (shape === "bulat" && model.camera_position === "tengah_atas") {
    cameraStyle = "center_circle";
  } else if (shape === "bulat" && widthRatio >= 0.34) {
    cameraStyle = "corner_circle";
  } else if (
    brand.includes("samsung") &&
    /^(galaxy a26|galaxy a36|galaxy a56|galaxy s21 fe|galaxy s22$)/i.test(name)
  ) {
    cameraStyle = "slim_pill_vertical";
  } else if (
    brand.includes("samsung") &&
    (year >= 2022 || /^(galaxy a32|galaxy a13)/i.test(name)) &&
    shape === "pil" &&
    model.flash_position === "samping_kanan"
  ) {
    cameraStyle = "frameless_rings";
  } else if ((brand.includes("xiaomi") || brand.includes("redmi")) && /^(redmi 12$|redmi 13$|redmi note 13$|redmi note 13 pro 4g|redmi note 13 pro\+)/i.test(name)) {
    cameraStyle = "frameless_rings";
  } else if (brand.includes("poco") && /^(m6|m6 pro|f5)$/i.test(name)) {
    cameraStyle = "frameless_rings";
  } else if (brand.includes("poco") && /^f6$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("realme") && /^(c33|c61|note 60|note 60x)$/i.test(name)) {
    cameraStyle = "frameless_rings";
  } else if (brand.includes("itel") && /^s25/i.test(name)) {
    cameraStyle = "frameless_rings";
  } else if (brand.includes("infinix") && /^note 50/i.test(name)) {
    cameraStyle = "octagonal_island";
  } else if (brand.includes("infinix") && /^hot 30$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if ((brand.includes("xiaomi") || brand.includes("redmi")) && /^redmi 13c$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("oppo") && /^(a17|a18|a38|a57|a58|a60|a76|a77s|a78|a79|a96|a98|a3$|a3x|a3 pro|reno 7 z|reno 8 t)/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("realme") && /^(10|c55|c67)$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (brand.includes("vivo") && /^(y16|y17s|y18|y27|v29e)$/i.test(name)) {
    cameraStyle = "two_big_rings";
  } else if (shape === "kotak") {
    cameraStyle = "square_island";
  } else if (shape === "pil" && ori === "horizontal") {
    cameraStyle = "slim_pill_horizontal";
  } else if (shape === "pil") {
    cameraStyle = "slim_pill_vertical";
  } else if (shape === "bulat") {
    cameraStyle = model.camera_position === "tengah_atas" ? "center_circle" : "corner_circle";
  } else {
    cameraStyle = "rectangular_island";
  }

  let lensSizePattern: LensSizePattern = "semua_sama";
  if (model.camera_count <= 1) {
    lensSizePattern = "tunggal";
  } else if (cameraStyle === "two_big_rings") {
    lensSizePattern = "2_ring_besar";
  } else if (brand.includes("infinix") && /^note 50/i.test(name)) {
    lensSizePattern = "1_besar_lainnya_kecil";
  } else if (
    ori === "segitiga" &&
    (brand.includes("realme") || brand.includes("infinix") || brand.includes("tecno") || brand.includes("itel") || brand.includes("iphone") || brand.includes("zte"))
  ) {
    lensSizePattern = "3_ring_besar_segitiga";
  } else if (
    (brand.includes("xiaomi") || brand.includes("redmi")) &&
    /^(redmi 9t|redmi 10$|redmi note 10|redmi note 11|redmi note 12|redmi note 13)/i.test(name)
  ) {
    lensSizePattern = "1_besar_lainnya_kecil";
  } else if (brand.includes("vivo") && /^(y21|y21a|y21s|y21t|y33s|y33t)$/i.test(name)) {
    lensSizePattern = "1_besar_lainnya_kecil";
  } else if (brand.includes("samsung") && /^(galaxy a13|galaxy a32|galaxy s23 ultra|galaxy s24 ultra|galaxy s25 ultra)$/i.test(name)) {
    lensSizePattern = "1_besar_lainnya_kecil";
  } else if (brand.includes("oppo") && /^(reno 7$|reno 8$|reno 8 5g|reno 10|reno 11)/i.test(name)) {
    lensSizePattern = "2_ring_besar";
  }

  let backFinish: BackFinish = "glossy";
  if (brand.includes("iphone") && /^(6s|7$|7 plus|15|16|11 pro|12 pro|13 pro|14 pro)/i.test(name)) {
    backFinish = "matte";
  } else if (brand.includes("iphone") || (brand.includes("samsung") && /^(galaxy a54|galaxy a55|galaxy a36|galaxy a56|galaxy s22|galaxy s23|galaxy s24|galaxy s25)/i.test(name))) {
    backFinish = "glass";
  } else if (brand.includes("oppo") && /^(a17|a17k|a12|reno 8 t)$/i.test(name)) {
    backFinish = "textured";
  } else if (brand.includes("vivo") && /^y15s$/i.test(name)) {
    backFinish = "textured";
  } else if ((brand.includes("xiaomi") || brand.includes("poco")) && /^(redmi 12$|redmi 13$|redmi a3|redmi 14c|m6$)/i.test(name)) {
    backFinish = "glass";
  } else if (year >= 2022 && frameEdge === "flat") {
    backFinish = "matte";
  }

  // Group models with near-identical exteriors that need a printed model code to confirm.
  let twinGroup: string | null = null;
  if (brand.includes("oppo")) {
    if (/^(a37|a39|a71|a83)$/i.test(name)) twinGroup = "oppo-classic-single-cam";
    else if (/^(a5s|a7|a11k|f9)$/i.test(name)) twinGroup = "oppo-horiz-pill-rear-fp";
    else if (/^(a15|a15s)$/i.test(name)) twinGroup = "oppo-a15-series";
    else if (/^(a5 2020|a9 2020)$/i.test(name)) twinGroup = "oppo-a5-a9-2020";
    else if (/^(f11|f11 pro)$/i.test(name)) twinGroup = "oppo-f11-series";
    else if (/^(a33|a53)$/i.test(name)) twinGroup = "oppo-a33-a53";
    else if (/^(a16e|a16k)$/i.test(name)) twinGroup = "oppo-a16e-a16k";
    else if (/^(a52|a92)$/i.test(name)) twinGroup = "oppo-a52-a92";
    else if (/^(a16|a54|a55)$/i.test(name)) twinGroup = "oppo-a16-a54";
    else if (/^(a18|a38)$/i.test(name)) twinGroup = "oppo-a18-a38";
    else if (/^(a58|a78)$/i.test(name)) twinGroup = "oppo-a58-a78";
    else if (/^(a57|a76|a77s)$/i.test(name)) twinGroup = "oppo-a57-a77s";
    else if (/^(a3$|a3x|a3 pro 5g)$/i.test(name)) twinGroup = "oppo-a3-a3x";
    else if (/^(reno 8|reno 8 5g)$/i.test(name)) twinGroup = "oppo-reno-8-series";
    else if (/^(reno 10 5g|reno 11 5g)$/i.test(name)) twinGroup = "oppo-reno-10-11";
  } else if (brand.includes("vivo")) {
    if (/^(y91|y93|y95)$/i.test(name)) twinGroup = "vivo-y91-y93-y95";
    else if (/^(y12|y15|y17|y19)$/i.test(name)) twinGroup = "vivo-y12-y15-y17";
    else if (/^(y20|y20s)$/i.test(name)) twinGroup = "vivo-y20-series";
    else if (/^(y12s|y15s)$/i.test(name)) twinGroup = "vivo-y12s-y15s";
    else if (/^(y21|y21a)$/i.test(name)) twinGroup = "vivo-y21-y21a";
    else if (/^(y21s|y21t|y33s|y33t)$/i.test(name)) twinGroup = "vivo-y21s-y33s";
    else if (/^(y30|y50)$/i.test(name)) twinGroup = "vivo-y30-y50";
    else if (/^(y01|y02|y02t)$/i.test(name)) twinGroup = "vivo-y01-y02";
    else if (/^(y03|y03t)$/i.test(name)) twinGroup = "vivo-y03-series";
    else if (/^(y17s|y18)$/i.test(name)) twinGroup = "vivo-y17s-y18";
    else if (/^(y19s|y28|y29)$/i.test(name)) twinGroup = "vivo-y19s-y28-y29";
    else if (/^(v27|v29)$/i.test(name)) twinGroup = "vivo-v27-v29";
    else if (/^(v40|v50)$/i.test(name)) twinGroup = "vivo-v40-v50";
  } else if (brand.includes("iqoo")) {
    if (/^(z7 5g|z7x 5g)$/i.test(name)) twinGroup = "iqoo-z7-series";
    else if (/^(z9 5g|z9x 5g)$/i.test(name)) twinGroup = "iqoo-z9-series";
  } else if (brand.includes("samsung")) {
    if (/^(galaxy a04|galaxy a04e)$/i.test(name)) twinGroup = "samsung-a04-a04e";
    else if (/^(galaxy a05|galaxy a06)$/i.test(name)) twinGroup = "samsung-a05-a06";
    else if (/^(galaxy a11|galaxy m11)$/i.test(name)) twinGroup = "samsung-a11-m11";
    else if (/^(galaxy a13|galaxy a32)$/i.test(name)) twinGroup = "samsung-a13-a32";
    else if (/^(galaxy a14|galaxy a15|galaxy a16|galaxy m14 5g|galaxy m15 5g)$/i.test(name)) twinGroup = "samsung-a14-a15-a16";
    else if (/^(galaxy a24|galaxy a25 5g)$/i.test(name)) twinGroup = "samsung-a24-a25";
    else if (/^(galaxy a34 5g|galaxy a35 5g)$/i.test(name)) twinGroup = "samsung-a34-a35";
    else if (/^(galaxy a36 5g|galaxy a56 5g)$/i.test(name)) twinGroup = "samsung-a36-a56";
    else if (/^(galaxy a51|galaxy a71)$/i.test(name)) twinGroup = "samsung-a51-a71";
    else if (/^(galaxy a52|galaxy a72)$/i.test(name)) twinGroup = "samsung-a52-a72";
    else if (/^(galaxy a54 5g|galaxy a55 5g)$/i.test(name)) twinGroup = "samsung-a54-a55";
    else if (/^(galaxy a53 5g|galaxy a73 5g)$/i.test(name)) twinGroup = "samsung-a53-a73";
    else if (/^(galaxy m34 5g|galaxy m54 5g)$/i.test(name)) twinGroup = "samsung-m34-m54";
    else if (/^(galaxy s22|galaxy s23|galaxy s23 fe|galaxy s24|galaxy s24 fe|galaxy s25)$/i.test(name)) twinGroup = "samsung-s23-s24-s25";
    else if (/^(galaxy s23 ultra|galaxy s24 ultra|galaxy s25 ultra)$/i.test(name)) twinGroup = "samsung-s-ultra";
    else if (/^(galaxy a12|galaxy m12|galaxy a22|galaxy m22|galaxy m32)$/i.test(name)) twinGroup = "samsung-a12-a22-m12";
  } else if (brand.includes("xiaomi") || brand.includes("redmi")) {
    if (/^(redmi note 5|redmi note 6 pro)$/i.test(name)) twinGroup = "redmi-note-5-6pro";
    else if (/^(redmi note 9s|redmi note 9 pro)$/i.test(name)) twinGroup = "redmi-note-9s-9pro";
    else if (/^(redmi 10c|redmi 12c)$/i.test(name)) twinGroup = "redmi-10c-12c";
    else if (/^(redmi note 10$|redmi note 10s)$/i.test(name)) twinGroup = "redmi-note-10-10s";
    else if (/^(redmi note 11$|redmi note 11s)$/i.test(name)) twinGroup = "redmi-note-11-11s";
    else if (/^(redmi note 14 pro 5g|redmi note 14 pro\+ 5g)$/i.test(name)) twinGroup = "redmi-note-14-pro";
    else if (/^(redmi a3|redmi a3x|redmi 14c)$/i.test(name)) twinGroup = "redmi-a3-14c";
  } else if (brand.includes("poco")) {
    if (/^(x3 nfc|x3 pro)$/i.test(name)) twinGroup = "poco-x3-series";
    else if (/^(x5 5g|x5 pro 5g)$/i.test(name)) twinGroup = "poco-x5-series";
    else if (/^(x6 5g|x6 pro 5g)$/i.test(name)) twinGroup = "poco-x6-series";
  } else if (brand.includes("realme")) {
    if (/^(c1|c2)$/i.test(name)) twinGroup = "realme-c1-c2";
    else if (/^(5|5i|5 pro)$/i.test(name)) twinGroup = "realme-5-series";
    else if (/^(c17|7i)$/i.test(name)) twinGroup = "realme-c17-7i";
    else if (/^(c21|c21y|c25|c25s|c25y)$/i.test(name)) twinGroup = "realme-c21-c25y";
    else if (/^(c51|c53|c63|note 50)$/i.test(name)) twinGroup = "realme-c51-c53-note50";
    else if (/^(c61|note 60|note 60x)$/i.test(name)) twinGroup = "realme-c61-note60";
    else if (/^(c75|c75x)$/i.test(name)) twinGroup = "realme-c75-series";
  } else if (brand.includes("infinix")) {
    if (/^(smart 8|hot 40|hot 40i|hot 40 pro)$/i.test(name)) twinGroup = "infinix-smart8-hot40-series";
    else if (/^(hot 10 play|hot 11 play)$/i.test(name)) twinGroup = "infinix-hot10-11-play";
    else if (/^(hot 50|hot 50 pro|hot 50 pro\+)$/i.test(name)) twinGroup = "infinix-hot50-series";
    else if (/^(note 30|note 30 pro)$/i.test(name)) twinGroup = "infinix-note30-series";
    else if (/^(note 40|note 40 pro)$/i.test(name)) twinGroup = "infinix-note40-series";
    else if (/^(note 50|note 50 pro)$/i.test(name)) twinGroup = "infinix-note50-series";
  } else if (brand.includes("tecno")) {
    if (/^(spark 10|spark 10c|spark 10 pro|spark 20|spark 20c|spark 20 pro|spark go 2024)$/i.test(name)) twinGroup = "tecno-spark-boba";
    else if (/^(spark 30|spark 30c)$/i.test(name)) twinGroup = "tecno-spark30-circle";
    else if (/^(pova 5|pova 5 pro 5g)$/i.test(name)) twinGroup = "tecno-pova5-series";
    else if (/^(pova 6|pova 6 pro 5g)$/i.test(name)) twinGroup = "tecno-pova6-series";
    else if (/^(camon 20|camon 20 pro)$/i.test(name)) twinGroup = "tecno-camon20-series";
    else if (/^(camon 30|camon 30 pro 5g)$/i.test(name)) twinGroup = "tecno-camon30-series";
  } else if (brand.includes("itel")) {
    if (/^(a60s|p40)$/i.test(name)) twinGroup = "itel-a60s-p40";
    else if (/^(rs4|s24)$/i.test(name)) twinGroup = "itel-rs4-s24";
    else if (/^(s25|s25 ultra)$/i.test(name)) twinGroup = "itel-s25-series";
  } else if (brand.includes("iphone")) {
    if (/^(8|se 2020|se 2022)$/i.test(name)) twinGroup = "iphone-8-se";
    else if (/^(7 plus|8 plus)$/i.test(name)) twinGroup = "iphone-7p-8p";
    else if (/^(x|xs|xs max)$/i.test(name)) twinGroup = "iphone-x-xs";
    else if (/^(12|12 mini)$/i.test(name)) twinGroup = "iphone-12-series";
    else if (/^(13|13 mini|14|14 plus|15|15 plus)$/i.test(name)) twinGroup = "iphone-13-14";
    else if (/^(16|16 plus)$/i.test(name)) twinGroup = "iphone-16-series";
    else if (/^(11 pro|11 pro max)$/i.test(name)) twinGroup = "iphone-11-pro";
    else if (/^(12 pro|12 pro max)$/i.test(name)) twinGroup = "iphone-12-pro";
    else if (/^(13 pro|13 pro max|14 pro|14 pro max)$/i.test(name)) twinGroup = "iphone-13p-14p";
    else if (/^(15 pro|15 pro max|16 pro|16 pro max)$/i.test(name)) twinGroup = "iphone-15p-16p";
  }

  const fpText =
    fingerprintType === "belakang"
      ? `sidik jari BELAKANG (${shapeLabel(model.fingerprint_position ?? "tengah_atas")})`
      : fingerprintType === "samping"
        ? "sidik jari SAMPING (tombol power)"
        : fingerprintType === "dalam_layar"
          ? "sidik jari DI LAYAR (in-display)"
          : "tanpa sidik jari";
  const finishText =
    backFinish === "textured"
      ? "punggung bertekstur/pola khusus"
      : backFinish === "glass"
        ? "punggung kaca"
        : backFinish === "matte"
          ? "punggung doff/matte"
          : "punggung mengilap";
  let specialCue = "";
  if (brand.includes("infinix") && /^note 50/i.test(name)) {
    specialCue = " · pulau kamera SEGI DELAPAN (octagonal) metalik 2025 dengan sudut miring 8 sisi (2 lensa kotak-membulat kiri + sensor pil bawah + lensa kanan atas + flash horizontal, BUKAN kotak membulat 3 ring bulat boba seperti Hot 40i/Smart 8)";
  } else if (brand.includes("infinix") && /^(hot 40i|hot 40|hot 40 pro|smart 8)$/i.test(name)) {
    specialCue = " · pulau kotak membulat berbingkai tipis dengan 3 ring bulat besar segitiga ala iPhone (2 lensa hitam besar vertikal di kiri + 1 ring flash bulat besar di kanan, plus titik sensor/LED kecil di atas ring flash pada seri Hot 40, BUKAN pulau segi delapan Note 50)";
  } else if (brand.includes("infinix") && /^smart 9$/i.test(name)) {
    specialCue = " · pulau kotak membulat berisi 2 lensa vertikal di kiri + flash kecil di kanan (BUKAN 3 ring boba segitiga)";
  } else if (brand.includes("infinix") && /^note 40 pro$/i.test(name)) {
    specialCue = " · pelat kamera PERSEGI PANJANG/KOTAK METALIK LEBAR (~72% lebar punggung atas) berisi grid 2x2: 2 lensa bulat besar vertikal di kiri + 1 lensa bulat kanan atas + CINCIN FLASH BULAT ACTIVE HALO (pola 4 LED bintang/cincin) di kanan bawah + strip teks vertikal di ujung kanan, TEPI MELENGKUNG (sering punggung kulit vegan hijau/emas), BUKAN 3 ring boba segitiga Hot 40i dan BUKAN flash kotak kecil tanpa cincin Active Halo milik Note 30";
  } else if (brand.includes("infinix") && /^note 40$/i.test(name)) {
    specialCue = " · pelat kamera PERSEGI PANJANG/KOTAK METALIK LEBAR (~72% lebar punggung atas) berisi grid 2x2: 2 lensa bulat besar vertikal di kiri + 1 lensa bulat kanan atas + CINCIN FLASH BULAT ACTIVE HALO (pola 4 LED bintang/cincin) di kanan bawah + strip teks vertikal di ujung kanan, TEPI DATAR, BUKAN 3 ring boba segitiga Hot 40i dan BUKAN flash kotak kecil tanpa cincin Active Halo milik Note 30";
  } else if (brand.includes("infinix") && /^note 30/i.test(name)) {
    specialCue = " · pelat kamera persegi panjang kilap lebar (~70% lebar atas) berisi 3 lensa grid 2x2 + lampu flash LED kotak kecil/quad di kanan bawah TANPA cincin bulat Active Halo (jika kanan bawah berbentuk CINCIN BULAT BESAR pola bintang Active Halo + pelat metalik perak/emas, pilih Note 40 / Note 40 Pro, BUKAN Note 30!)";
  } else if (brand.includes("tecno") && /^camon 30/i.test(name)) {
    specialCue = " · modul LINGKARAN besar bergaya rangefinder di KIRI ATAS (bukan tengah) dengan titik indikator lampu merah kecil di sampingnya";
  } else if (brand.includes("tecno") && /^spark 30 pro$/i.test(name)) {
    specialCue = " · modul LINGKARAN besar bergaya watch-dial di KIRI ATAS (off-center, bukan tengah atas seperti Spark 30/30C)";
  } else if (brand.includes("realme") && /^(c61|note 60|note 60x)$/i.test(name)) {
    specialCue = " · 2 ring kamera bulat vertikal terpisah langsung di punggung datar + flash di kanan (BUKAN 3 ring boba segitiga ala C51/C53/Note 50)";
  } else if (brand.includes("vivo") && /^v30$/i.test(name)) {
    specialCue = " · modul persegi panjang vertikal terbagi 2: lensa kamera di paruh atas + lampu kotak Aura Light besar di paruh bawah";
  } else if (brand.includes("vivo") && /^(y19s|y28|y29)$/i.test(name)) {
    specialCue = " · modul persegi panjang/kotak vertikal kiri atas dengan 2 lensa vertikal + cincin lampu notifikasi Dynamic Light";
  } else if (brand.includes("samsung") && /^galaxy a13$/i.test(name)) {
    specialCue = " · 4 lensa frameless pola L: lensa kecil ke-4 (HITAM GELAP) di kanan ATAS, LED flash (PUTIH TERANG) di BAWAH lensa ke-4";
  } else if (brand.includes("samsung") && /^galaxy a32$/i.test(name)) {
    specialCue = " · 4 lensa frameless pola L: LED flash (PUTIH TERANG) di kanan ATAS, lensa kecil ke-4 (HITAM GELAP) di BAWAH flash";
  } else if (brand.includes("oppo") && /^a12$/i.test(name)) {
    specialCue = " · ciri khas punggung berpola POTONGAN BERLIAN/POLIGON geometris (tolak A12 jika punggung polos mulus tanpa pola poligon)";
  } else if (brand.includes("vivo") && /^(y21|y21a|y21s|y21t|y33s|y33t)$/i.test(name)) {
    specialCue = " · ciri khas strip flash PERAK horizontal di bawah modul gelap (1 lensa utama besar atas + 2 kecil tengah)";
  } else if (brand.includes("vivo") && /^(y12s|y15s)$/i.test(name)) {
    specialCue = " · pulau hitam kompak kecil 2 lensa sedang + flash mini di dalam sudut pulau, tanpa strip perak bawah dan tanpa 2 ring raksasa menonjol";
  } else if (brand.includes("vivo") && /^(y16|y17s|y18|y19s|y27|y28|y29)$/i.test(name)) {
    specialCue = " · 2 ring kamera RAKSASA bulat menonjol besar vertikal di atas panel kilap";
  } else if (brand.includes("tecno") && /^spark 10 pro$/i.test(name)) {
    specialCue = " · 3 ring boba segitiga + titik sensor kecil tambahan di kanan atas DI ATAS ring flash + teks 50MP AI CAMERA";
  } else if ((brand.includes("xiaomi") || brand.includes("redmi")) && /^redmi note 10 pro$/i.test(name)) {
    specialCue = " · 4 lensa persegi panjang + bingkai perak lensa atas + tulisan ULTRA PREMIUM (kode M2101K6G / 108MP; bentuk punggung sangat mirip Note 10/10S, jangan tolak bila kode M2101K6G terlihat atau buram)";
  } else if ((brand.includes("xiaomi") || brand.includes("redmi")) && /^(redmi note 10$|redmi note 10s$|redmi note 11|redmi 10$|redmi 9t)/i.test(name)) {
    specialCue = " · bingkai perak/silver melingkari lensa paling atas (Note 10/10S/10 Pro berbagi modul 4 lensa + tulisan ULTRA PREMIUM)";
  } else if ((brand.includes("xiaomi") || brand.includes("redmi")) && /^redmi 9$/i.test(name)) {
    specialCue = " · pil vertikal tengah atas + sidik jari bulat di bawah pil dalam lingkaran tekstur";
  } else if (brand.includes("iphone") && /^15$/i.test(name)) {
    specialCue = " · kaca belakang MATTE/buram + 2 lensa diagonal (bedakan dari iPhone 13/14 yang kaca mengilap)";
  }

  const microCue = getModelMicroCue(model.brand, model.model_name);
  const distinguisher = `${model.camera_count} lensa (${model.camera_layout ?? "-"}, ${styleLabel(cameraStyle)}, ${lensPatternLabel(lensSizePattern)}) · ${portLabel(portType)} · ${audioJackLabel(audioJack)} · ${fpText} · tepi ${frameEdge === "flat" ? "datar" : "melengkung"} (${finishText})${specialCue}${microCue}`;

  const twinTag = twinGroup ? ` | KEMBAR:${twinGroup}` : "";
  const summaryId = `${model.id} | ${model.brand} ${model.model_name}${year ? ` (${year})` : ""} | ${distinguisher}${twinTag}`;

  return {
    frameEdge,
    cameraStyle,
    lensSizePattern,
    portType,
    audioJack,
    fingerprintType,
    sideFingerprint,
    backFinish,
    twinGroup,
    distinguisher,
    summaryId,
  };
}

export function compareModelsDistinguishers(modelA: ModelRow, modelB: ModelRow): string[] {
  const hwA = deriveHardwareProfile(modelA);
  const hwB = deriveHardwareProfile(modelB);
  const diffs: string[] = [];

  if (hwA.fingerprintType !== hwB.fingerprintType) {
    diffs.push(
      `Sidik jari: ${modelA.model_name} (${fingerprintTypeLabel(hwA.fingerprintType)}) vs ${modelB.model_name} (${fingerprintTypeLabel(hwB.fingerprintType)})`,
    );
  }
  if (hwA.portType !== hwB.portType) {
    diffs.push(`Port: ${modelA.model_name} (${portLabel(hwA.portType)}) vs ${modelB.model_name} (${portLabel(hwB.portType)})`);
  }
  if (hwA.audioJack !== hwB.audioJack) {
    diffs.push(`Jack audio: ${modelA.model_name} (${audioJackLabel(hwA.audioJack)}) vs ${modelB.model_name} (${audioJackLabel(hwB.audioJack)})`);
  }
  if (hwA.cameraStyle !== hwB.cameraStyle || modelA.camera_count !== modelB.camera_count || modelA.camera_layout !== modelB.camera_layout) {
    diffs.push(
      `Kamera: ${modelA.model_name} (${modelA.camera_count} lensa ${modelA.camera_layout ?? ""}, ${styleLabel(hwA.cameraStyle)}) vs ${modelB.model_name} (${modelB.camera_count} lensa ${modelB.camera_layout ?? ""}, ${styleLabel(hwB.cameraStyle)})`,
    );
  }
  if (hwA.frameEdge !== hwB.frameEdge) {
    diffs.push(`Tepi bodi: ${modelA.model_name} (${hwA.frameEdge === "flat" ? "datar" : "melengkung"}) vs ${modelB.model_name} (${hwB.frameEdge === "flat" ? "datar" : "melengkung"})`);
  }
  if (!diffs.length) {
    diffs.push("Bodi dan kamera kembar fisik, pastikan lewat kode model atau tulisan kecil di punggung bawah");
  }
  return diffs;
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

export function normalizePortType(value: unknown): PortType | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("type_c") || text.includes("usb_c") || text === "usbc" || text === "c") return "usb_c";
  if (text.includes("micro")) return "micro_usb";
  if (text.includes("light")) return "lightning";
  return null;
}

export function normalizeAudioJack(value: unknown): AudioJackPosition | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("none") || text.includes("tidak") || text === "no") return "tidak_ada";
  if (text.includes("top") || text.includes("atas")) return "atas";
  if (text.includes("bottom") || text.includes("bawah")) return "bawah";
  return null;
}

export function normalizeBackFinish(value: unknown): BackFinish | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("leather") || text.includes("kulit") || text.includes("textur") || text.includes("pola") || text.includes("diamond")) {
    return "textured";
  }
  if (text.includes("glass") || text.includes("kaca")) return "glass";
  if (text.includes("matte") || text.includes("doff") || text.includes("buram")) return "matte";
  if (text.includes("gloss") || text.includes("kilap") || text.includes("shiny")) return "glossy";
  return null;
}

export function normalizeLensSizePattern(value: unknown): LensSizePattern | null {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("tunggal") || text.includes("single")) return "tunggal";
  if (text.includes("3_ring") || text.includes("tiga_ring") || text.includes("boba")) return "3_ring_besar_segitiga";
  if (text.includes("2_ring") || text.includes("dua_ring") || text.includes("two_big")) return "2_ring_besar";
  if (text.includes("1_besar") || text.includes("one_large") || text.includes("main_large")) return "1_besar_lainnya_kecil";
  if (text.includes("sama") || text.includes("equal") || text.includes("uniform")) return "semua_sama";
  return null;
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
  if (text.includes("corner_circle") || text.includes("left_circle")) return "corner_circle";
  if (text.includes("center_circle") || text.includes("circular") || text.includes("lingkaran")) return "center_circle";
  if (text.includes("pill_horiz") || text.includes("horizontal_pill")) return "slim_pill_horizontal";
  if (text.includes("pill_vert") || text.includes("vertical_pill") || text.includes("slim_pill")) return "slim_pill_vertical";
  if (text.includes("octag") || text.includes("segi_delapan") || text.includes("segi delapan") || text.includes("chamfer")) {
    return "octagonal_island";
  }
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
  return null;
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
    text.includes("tidak_terlihat") ||
    text.includes("not_visible") ||
    text.includes("obscured") ||
    text.includes("cropped")
  ) {
    return null;
  }
  if (
    text.includes("dalam_layar") ||
    text.includes("di_layar") ||
    text.includes("in_display") ||
    text.includes("under_display") ||
    text.includes("on_screen") ||
    text.includes("screen") ||
    text === "layar"
  ) {
    return "dalam_layar";
  }
  if (text.includes("samping_modul") || text.includes("samping_kamera") || text.includes("beside_module") || text.includes("beside_camera")) {
    return "samping_modul";
  }
  if (
    text === "samping" ||
    text.includes("samping_tombol") ||
    text.includes("tombol_power") ||
    text.includes("tombol_samping") ||
    text.includes("side") ||
    text.includes("power_button")
  ) {
    return "samping_tombol_power";
  }
  if (text.includes("none") || text.includes("tidak") || text === "no") {
    return "tidak_ada";
  }
  if (text.includes("inside") || text.includes("dalam_modul") || text.includes("camera_island") || text.includes("bawah_modul")) {
    return "dalam_modul_kamera";
  }
  if (
    text === "belakang" ||
    text.includes("top_center") ||
    text.includes("tengah_atas") ||
    text.includes("upper") ||
    text.includes("rear")
  ) {
    return "tengah_atas";
  }
  if (text.includes("back_center") || text.includes("tengah_punggung") || text.includes("punggung") || text.includes("center") || text === "tengah") {
    return "tengah_punggung";
  }
  return null;
}

export function normalizeLayout(value: unknown) {
  const text = normalizeText(value);
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat") return null;
  if (text.includes("single") || text.includes("tunggal")) return "1-tunggal";
  if (text.includes("diag")) return "2-diagonal";
  if (text.includes("triangle") || text.includes("segitiga")) return "3-segitiga";
  if (/^4[-_]?l$/.test(text) || text.includes("l_shape")) return "4-l";
  if (text.includes("vertical") || text.includes("vertikal")) {
    return text.includes("3") ? "3-vertikal" : text.includes("4") ? "4-vertikal" : "2-vertikal";
  }
  if (text.includes("grid") || text.includes("square") || text.includes("kotak")) {
    return text.includes("3") ? "3-kotak" : "4-kotak";
  }
  if (
    (text.includes("horiz") || text.includes("sejajar")) &&
    !/[34]/.test(text) &&
    !text.includes("besar") &&
    !text.includes("atas")
  ) {
    return "2-horizontal";
  }
  return null;
}

function cameraStylesCompatible(actual: CameraStyle, expected: CameraStyle): "exact" | "close" | "conflict" {
  if (actual === expected) return "exact";
  const closePairs: [CameraStyle, CameraStyle][] = [
    ["two_big_rings", "rectangular_island"],
    ["two_big_rings", "frameless_rings"],
    ["two_big_rings", "slim_pill_vertical"],
    ["square_island", "rectangular_island"],
    ["slim_pill_vertical", "rectangular_island"],
    ["slim_pill_vertical", "frameless_rings"],
    ["slim_pill_vertical", "center_circle"],
    ["corner_circle", "center_circle"],
  ];
  if (closePairs.some(([a, b]) => (a === actual && b === expected) || (b === actual && a === expected))) {
    return "close";
  }
  return "conflict";
}

export function isWideHorizontalPlate(model: ModelRow, hw: HardwareProfile): boolean {
  if (hw.cameraStyle === "wide_visor") return true;
  if ((model.camera_module_width_ratio ?? 0) >= 0.60) return true;
  if (model.fingerprint_position === "dalam_modul_kamera" && (model.camera_module_width_ratio ?? 0) >= 0.40) return true;
  return false;
}

function isCenterSquircleIsland(model: ModelRow): boolean {
  return model.camera_position === "tengah_atas" && model.camera_shape === "bulat" && model.camera_layout === "3-kotak";
}

function isCircularGridCutout(model: ModelRow, observedCount: number | null): boolean {
  return (
    model.camera_shape === "bulat" &&
    (model.camera_layout === "4-kotak" || model.camera_layout === "3-kotak") &&
    observedCount !== null &&
    observedCount >= 2 &&
    observedCount <= 4
  );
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

export function hasAnyModification(mods: ModificationSignals | null | undefined): boolean {
  if (!mods) return false;
  return Boolean(mods.hasCase || mods.hasSkinOrSticker || mods.possibleAftermarketBack);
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

  const widePlate = isWideHorizontalPlate(model, hw);
  const centerSquircle = isCenterSquircleIsland(model);

  if (features.cameraVisible !== false && features.cameraStyle) {
    totalWeight += 0.16;
    const widePlateStyleMatch =
      widePlate &&
      (features.cameraStyle === "wide_visor" ||
        features.cameraStyle === "square_island" ||
        features.cameraStyle === "rectangular_island");
    const centerSquircleStyleMatch =
      centerSquircle &&
      (features.cameraStyle === "square_island" || features.cameraStyle === "center_circle");
    const compat =
      widePlateStyleMatch || centerSquircleStyleMatch
        ? "exact"
        : cameraStylesCompatible(features.cameraStyle, hw.cameraStyle);
    if (compat === "exact") {
      earned += 0.16;
      matchedCues.push(styleLabel(hw.cameraStyle));
    } else if (compat === "close") {
      const darkIslandPair =
        (features.cameraStyle === "square_island" && hw.cameraStyle === "rectangular_island") ||
        (features.cameraStyle === "rectangular_island" && hw.cameraStyle === "square_island") ||
        (features.cameraStyle === "center_circle" && hw.cameraStyle === "corner_circle") ||
        (features.cameraStyle === "corner_circle" && hw.cameraStyle === "center_circle");
      earned += darkIslandPair ? 0.11 : 0.09;
      penalty += darkIslandPair ? 0.03 : 0.05;
      maxAllowedScore = Math.min(maxAllowedScore, darkIslandPair ? 0.80 : 0.74);
    } else {
      hardContradictions += 1;
      penalty += 0.26;
      maxAllowedScore = Math.min(maxAllowedScore, 0.44);
      contradictions.push(`gaya kamera katalog ${styleLabel(hw.cameraStyle)}`);
    }
  }

  if (features.cameraVisible !== false && features.cameraShape && model.camera_shape) {
    totalWeight += 0.11;
    const framelessShapeMatch = hw.cameraStyle === "frameless_rings";
    const centerPillHaloMatch =
      model.camera_position === "tengah_atas" &&
      ((model.camera_shape === "bulat" && (features.cameraShape === "pil" || features.cameraShape === "persegi_panjang")) ||
        (features.cameraShape === "bulat" && (model.camera_shape === "pil" || model.camera_shape === "persegi_panjang")));
    const centerSquircleShapeMatch = centerSquircle && features.cameraShape === "kotak";
    if (features.cameraShape === model.camera_shape || framelessShapeMatch || centerSquircleShapeMatch) {
      earned += 0.11;
      matchedCues.push(`modul ${shapeLabel(model.camera_shape)}`);
    } else if (centerPillHaloMatch) {
      earned += 0.09;
      penalty += 0.015;
      matchedCues.push(`modul ${shapeLabel(model.camera_shape)}`);
    } else if (
      (features.cameraShape === "kotak" && model.camera_shape === "persegi_panjang") ||
      (features.cameraShape === "persegi_panjang" && model.camera_shape === "kotak")
    ) {
      earned += 0.08;
      penalty += 0.03;
      maxAllowedScore = Math.min(maxAllowedScore, 0.80);
    } else {
      penalty += 0.18;
      maxAllowedScore = Math.min(maxAllowedScore, 0.52);
      contradictions.push(`modul katalog ${shapeLabel(model.camera_shape)}, bukan ${shapeLabel(features.cameraShape)}`);
    }
  }

  if (features.cameraVisible !== false && features.cameraCount !== null && model.camera_count > 0) {
    totalWeight += 0.12;
    const isBobaThreeRing =
      hw.lensSizePattern === "3_ring_besar_segitiga" &&
      (features.cameraCount === 2 || features.cameraCount === 3) &&
      (model.camera_count === 2 || model.camera_count === 3);
    const circularGridOk = isCircularGridCutout(model, features.cameraCount);
    const diff = isBobaThreeRing || circularGridOk ? 0 : Math.abs(features.cameraCount - model.camera_count);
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

  if (features.cameraVisible !== false && features.cameraLayout && model.camera_layout) {
    totalWeight += 0.09;
    const actualOri = layoutOrientation(features.cameraLayout);
    const expectedOri = layoutOrientation(model.camera_layout);
    const fourLVertMatch =
      (model.camera_layout === "4-l" && actualOri === "vertikal") ||
      (features.cameraLayout === "4-l" && expectedOri === "vertikal");
    if (features.cameraLayout === model.camera_layout || (actualOri && actualOri === expectedOri)) {
      earned += 0.09;
      matchedCues.push(`susunan ${model.camera_layout.replace("-", " ")}`);
    } else if (fourLVertMatch) {
      earned += 0.07;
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

  if (features.cameraVisible !== false && features.lensSizePattern) {
    totalWeight += 0.05;
    const equalDualRingsMatch =
      model.camera_count === 2 &&
      ((features.lensSizePattern === "semua_sama" && hw.lensSizePattern === "2_ring_besar") ||
        (features.lensSizePattern === "2_ring_besar" && hw.lensSizePattern === "semua_sama"));
    if (features.lensSizePattern === hw.lensSizePattern || equalDualRingsMatch) {
      earned += 0.05;
      matchedCues.push(lensPatternLabel(hw.lensSizePattern));
    } else if (features.lensSizePattern === "tunggal" || hw.lensSizePattern === "tunggal") {
      penalty += 0.10;
      maxAllowedScore = Math.min(maxAllowedScore, 0.62);
      contradictions.push(`ukuran lensa katalog ${lensPatternLabel(hw.lensSizePattern)}`);
    } else if (
      (features.lensSizePattern === "3_ring_besar_segitiga" && hw.cameraStyle === "octagonal_island") ||
      (hw.lensSizePattern === "3_ring_besar_segitiga" && features.cameraStyle === "octagonal_island")
    ) {
      hardContradictions += 1;
      penalty += 0.28;
      maxAllowedScore = Math.min(maxAllowedScore, 0.40);
      contradictions.push(`bentuk modul katalog ${styleLabel(hw.cameraStyle)} tidak cocok dengan 3 ring boba segitiga`);
    } else {
      // Soft nuance between uniform vs 1-large-plus-small; never hard-cap an otherwise verified model.
      earned += 0.01;
      penalty += 0.025;
    }
  }

  if (features.cameraVisible !== false && features.cameraPosition && model.camera_position) {
    totalWeight += 0.08;
    const actualCenter = features.cameraPosition === "tengah_atas" || features.cameraPosition === "tengah";
    const expectedCenter = model.camera_position === "tengah_atas" || model.camera_position === "tengah";
    const actualCorner = features.cameraPosition === "kiri_atas" || features.cameraPosition === "kanan_atas";
    const expectedCorner = model.camera_position === "kiri_atas" || model.camera_position === "kanan_atas";
    if (features.cameraPosition === model.camera_position || (actualCorner && expectedCorner)) {
      // Photos rotated 90/180 degrees often shift a top-left module into top-right of the image frame.
      earned += 0.08;
      matchedCues.push(`posisi ${shapeLabel(model.camera_position)}`);
    } else if (actualCenter && expectedCenter) {
      earned += 0.07;
    } else if (widePlate && (actualCenter || actualCorner)) {
      // Wide horizontal camera plates (Infinix Note 30/40, POCO visors, Tecno Pova 6) span across top-center
      // so VLMs legitimately report either kiri_atas or tengah_atas.
      earned += 0.07;
      matchedCues.push("pelat kamera lebar bagian atas");
    } else if (actualCenter !== expectedCenter) {
      // Center-mounted camera modules (Redmi 9, POCO X3, OPPO F11) never match narrow top-left corner modules.
      hardContradictions += 1;
      penalty += 0.24;
      maxAllowedScore = Math.min(maxAllowedScore, 0.46);
      contradictions.push(`posisi kamera katalog ${shapeLabel(model.camera_position)}, bukan ${shapeLabel(features.cameraPosition)}`);
    } else {
      penalty += 0.14;
      maxAllowedScore = Math.min(maxAllowedScore, 0.58);
      contradictions.push(`posisi kamera katalog ${shapeLabel(model.camera_position)}`);
    }
  }

  if (features.cameraVisible !== false && features.flashPosition && model.flash_position) {
    totalWeight += 0.02;
    if (features.flashPosition === model.flash_position) earned += 0.02;
  }

  if (features.portType) {
    totalWeight += 0.18;
    if (features.portType === hw.portType) {
      earned += 0.18;
      matchedCues.push(`port ${portLabel(hw.portType)}`);
    } else {
      hardContradictions += 1;
      penalty += 0.40;
      maxAllowedScore = Math.min(maxAllowedScore, 0.34);
      contradictions.push(`port katalog ${portLabel(hw.portType)}, bukan ${portLabel(features.portType)}`);
    }
  }

  if (features.audioJack) {
    totalWeight += 0.08;
    if (features.audioJack === hw.audioJack) {
      earned += 0.08;
      matchedCues.push(audioJackLabel(hw.audioJack));
    } else {
      penalty += 0.18;
      maxAllowedScore = Math.min(maxAllowedScore, 0.52);
      contradictions.push(`katalog ${audioJackLabel(hw.audioJack)}`);
    }
  }

  const expectedFp = model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
  const actualHasFp = hasBackFingerprint(features.fingerprintPosition);
  const expectedHasFp = hasBackFingerprint(expectedFp);
  if (actualHasFp !== null && expectedHasFp !== null) {
    totalWeight += 0.22;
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
      earned += 0.22;
      matchedCues.push("tanpa sidik jari belakang");
    } else {
      const actualFp = features.fingerprintPosition!;
      if (actualFp === expectedFp) {
        earned += 0.22;
        matchedCues.push("sidik jari belakang cocok");
      } else if (REAR_CENTER_FP.has(actualFp) && REAR_CENTER_FP.has(expectedFp)) {
        earned += 0.21;
        matchedCues.push("sidik jari tengah belakang");
      } else if (
        model.camera_position === "tengah_atas" &&
        ((actualFp === "tengah_atas" && expectedFp === "dalam_modul_kamera") ||
          (actualFp === "dalam_modul_kamera" && expectedFp === "tengah_atas"))
      ) {
        earned += 0.20;
        matchedCues.push("sidik jari tengah belakang di bawah modul");
      } else {
        earned += 0.10;
        penalty += 0.09;
        maxAllowedScore = Math.min(maxAllowedScore, 0.66);
        contradictions.push(`posisi sidik jari katalog ${shapeLabel(expectedFp)}`);
      }
    }
  } else {
    maxAllowedScore = Math.min(maxAllowedScore, 0.72);
  }

  if (features.fingerprintPosition === "dalam_layar") {
    totalWeight += 0.14;
    if (hw.fingerprintType === "dalam_layar") {
      earned += 0.14;
      matchedCues.push("sidik jari di layar");
    } else {
      hardContradictions += 1;
      penalty += 0.30;
      maxAllowedScore = Math.min(maxAllowedScore, 0.38);
      contradictions.push(`sidik jari katalog ${fingerprintTypeLabel(hw.fingerprintType)}, bukan di layar`);
    }
  } else if (features.fingerprintPosition === "samping_tombol_power") {
    totalWeight += 0.12;
    if (hw.fingerprintType === "samping") {
      earned += 0.12;
      matchedCues.push("sidik jari tombol samping");
    } else {
      hardContradictions += 1;
      penalty += 0.28;
      maxAllowedScore = Math.min(maxAllowedScore, 0.42);
      contradictions.push(`sidik jari katalog ${fingerprintTypeLabel(hw.fingerprintType)}, bukan tombol samping`);
    }
  }

  if (features.sideFingerprint === true) {
    totalWeight += 0.10;
    if (hw.sideFingerprint) {
      earned += 0.10;
      matchedCues.push("sidik jari samping");
    } else {
      hardContradictions += 1;
      penalty += 0.28;
      maxAllowedScore = Math.min(maxAllowedScore, 0.42);
      contradictions.push(`katalog ${fingerprintTypeLabel(hw.fingerprintType)}`);
    }
  } else if (features.sideFingerprint === false) {
    // Straight-on back photos rarely show the right-edge power button, so never hard-veto side-FP models on false.
    totalWeight += 0.03;
    if (!hw.sideFingerprint) {
      earned += 0.03;
    } else {
      penalty += 0.03;
    }
  }

  // Edge curvature is weaker than camera/port evidence on straight-on back photos, so soften rather than hard-veto.
  if (features.frameEdge) {
    totalWeight += 0.08;
    if (features.frameEdge === hw.frameEdge) {
      earned += 0.08;
      matchedCues.push(hw.frameEdge === "flat" ? "tepi datar" : "tepi melengkung");
    } else {
      penalty += 0.14;
      maxAllowedScore = Math.min(maxAllowedScore, 0.68);
      contradictions.push(
        hw.frameEdge === "flat" ? "tepi bodi katalog datar, bukan melengkung" : "tepi bodi katalog melengkung, bukan datar",
      );
    }
  }

  // Same phone model ships in matte, glossy, and textured colorways and shop lighting shifts glare,
  // so keep backFinish as a gentle tie-breaker instead of penalizing color variants.
  if (features.backFinish) {
    totalWeight += 0.03;
    if (features.backFinish === hw.backFinish) {
      earned += 0.03;
    } else {
      penalty += 0.015;
    }
  }

  if (features.modifications) {
    if (features.modifications.possibleAftermarketBack) {
      maxAllowedScore = Math.min(maxAllowedScore, 0.52);
    }
    if (features.modifications.hasCase || features.modifications.hasSkinOrSticker) {
      maxAllowedScore = Math.min(maxAllowedScore, 0.56);
    }
  }

  if (features.cameraVisible === false) {
    maxAllowedScore = Math.min(maxAllowedScore, 0.48);
  }
  if (totalWeight < 0.35) {
    maxAllowedScore = Math.min(maxAllowedScore, 0.56);
  }

  let base = totalWeight > 0 ? Math.min(0.84, earned / totalWeight) : 0.32;
  base -= penalty;

  let microDetailDelta = 0;
  if (hardContradictions === 0) {
    const micro = scoreMicroDetailTieBreaker(features, model.brand, model.model_name);
    microDetailDelta = micro.delta;
    if (micro.delta !== 0) {
      base += micro.delta;
      for (const cue of micro.matchedCues) matchedCues.push(cue);
      if (micro.mismatchNote) {
        contradictions.push(micro.mismatchNote);
        maxAllowedScore = Math.min(maxAllowedScore, 0.76);
      }
    }
  }

  for (const pair of confusions) {
    const similar = !pair.last_camera_features || featuresSimilar(features, pair.last_camera_features);
    const factor = Math.min(0.22, pair.wrong_count * (similar ? 0.08 : 0.03));
    if (pair.wrong_model_id === model.id) base -= factor;
    if (pair.correct_model_id === model.id && hardContradictions === 0) base += factor;
  }

  for (const correction of corrections) {
    if (!featuresSimilar(features, correction.camera_features)) continue;
    if (correction.wrong_model_id === model.id) base -= 0.10;
    if (correction.correct_model_id === model.id && hardContradictions === 0) base += 0.12;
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
    microDetailDelta,
  };
}

export function isOcrCodePhysicallyCompatible(
  features: Features,
  model: ModelRow,
  confusions: ConfusionRow[] = [],
  corrections: CorrectionRow[] = [],
): { compatible: boolean; reason: string | null } {
  const hw = deriveHardwareProfile(model);
  const expectedFp = model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
  const actualRearFp = hasBackFingerprint(features.fingerprintPosition);
  const expectedRearFp = hasBackFingerprint(expectedFp);
  if (actualRearFp !== null && expectedRearFp !== null && actualRearFp !== expectedRearFp) {
    return {
      compatible: false,
      reason: expectedRearFp ? "katalog punya sidik jari belakang" : "katalog tanpa sidik jari belakang",
    };
  }

  if (features.cameraVisible !== false && features.cameraCount !== null && model.camera_count > 0) {
    const isBobaThreeRing =
      hw.lensSizePattern === "3_ring_besar_segitiga" &&
      (features.cameraCount === 2 || features.cameraCount === 3) &&
      (model.camera_count === 2 || model.camera_count === 3);
    const circularGridOk = isCircularGridCutout(model, features.cameraCount);
    const diff = isBobaThreeRing || circularGridOk ? 0 : Math.abs(features.cameraCount - model.camera_count);
    if (diff >= 1) {
      return {
        compatible: false,
        reason: `katalog ${model.camera_count} lensa, foto menampilkan ${features.cameraCount} lensa`,
      };
    }
  }

  if (features.cameraVisible !== false && features.cameraPosition && model.camera_position && !isWideHorizontalPlate(model, hw)) {
    const actualCenter = features.cameraPosition === "tengah_atas" || features.cameraPosition === "tengah";
    const expectedCenter = model.camera_position === "tengah_atas" || model.camera_position === "tengah";
    if (actualCenter !== expectedCenter) {
      return {
        compatible: false,
        reason: `posisi kamera katalog ${shapeLabel(model.camera_position)}`,
      };
    }
  }

  const physics = evaluateModelPhysics(features, model, confusions, corrections);
  if (physics.hardContradictions > 0) {
    return {
      compatible: false,
      reason: physics.contradictions[0] ?? "ciri fisik tidak cocok dengan kode terbaca",
    };
  }
  return { compatible: true, reason: null };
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

  const scored = candidateModels.map((model) => {
    const hw = deriveHardwareProfile(model);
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
        // Verifier-rejected models must always rank strictly below verifier-confirmed candidates.
        hardCount += 3;
        effectiveCap = Math.min(effectiveCap, 0.30);
        contradictions.unshift(aiGuess.reason ?? "kamera & bodi tidak cocok di verifikasi visual");
        fusedScore = Math.min(effectiveCap, physics.score * 0.45);
      } else if (physics.hardContradictions > 0) {
        const actualCenter = features.cameraPosition === "tengah_atas" || features.cameraPosition === "tengah";
        const expectedCenter = model.camera_position === "tengah_atas" || model.camera_position === "tengah";
        const isBobaThreeRing =
          hw.lensSizePattern === "3_ring_besar_segitiga" &&
          (features.cameraCount === 2 || features.cameraCount === 3) &&
          (model.camera_count === 2 || model.camera_count === 3);
        const countHardConflict =
          features.cameraVisible !== false &&
          features.cameraCount !== null &&
          model.camera_count > 0 &&
          !isBobaThreeRing &&
          !isCircularGridCutout(model, features.cameraCount) &&
          Math.abs(features.cameraCount - model.camera_count) >= 2;
        const posHardConflict =
          features.cameraVisible !== false &&
          Boolean(features.cameraPosition) &&
          Boolean(model.camera_position) &&
          !isWideHorizontalPlate(model, hw) &&
          actualCenter !== expectedCenter;
        const octagonalHardConflict =
          features.cameraVisible !== false &&
          ((hw.cameraStyle === "octagonal_island" &&
            (features.cameraStyle === "square_island" ||
              features.lensSizePattern === "3_ring_besar_segitiga" ||
              layoutOrientation(features.cameraLayout) === "segitiga")) ||
            (features.cameraStyle === "octagonal_island" && hw.cameraStyle !== "octagonal_island"));
        const hasIroncladConflict =
          (features.portType !== null && features.portType !== undefined && features.portType !== hw.portType) ||
          (hasBackFingerprint(features.fingerprintPosition) !== null &&
            hasBackFingerprint(features.fingerprintPosition) !==
              hasBackFingerprint(model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada"))) ||
          posHardConflict ||
          countHardConflict ||
          octagonalHardConflict;
        if (!hasIroncladConflict && (aiGuess.verdict === "strong_match" || aiGuess.verdict === "possible")) {
          // Stage-2 visually verified this candidate (including physical twins marked 'possible');
          // soften noisy coarse camera tags so an unverified mismatch cannot rank above it.
          hardCount = Math.max(0, hardCount - 1);
          if (aiGuess.verdict === "strong_match") {
            effectiveCap = Math.min(0.76, Math.max(effectiveCap, 0.72));
            fusedScore = Math.min(effectiveCap, aiGuess.confidence * 0.65 + Math.max(0.45, physics.score) * 0.35);
          } else {
            effectiveCap = Math.min(0.65, Math.max(effectiveCap, 0.64));
            fusedScore = Math.min(effectiveCap, aiGuess.confidence * 0.55 + Math.max(0.45, physics.score) * 0.45);
          }
        } else {
          const cappedAi = Math.min(aiGuess.confidence, effectiveCap);
          fusedScore = Math.min(effectiveCap, physics.score * 0.8 + cappedAi * 0.2);
        }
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

    const freeTieBoost = (features.freeModelGuesses ?? []).reduce((best, g) => {
      const q = g.name.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
      const nameOnly = model.model_name.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
      const full = `${model.brand} ${model.model_name}`.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
      if (q === full || q === nameOnly || q.endsWith(` ${nameOnly}`)) {
        return Math.max(best, g.confidence);
      }
      return best;
    }, 0);

    return {
      item: {
        id: model.id,
        brand: model.brand,
        model_name: model.model_name,
        code: codeByModel.get(model.id) ?? "",
        score: rounded,
        hardContradictions: hardCount,
        contradictions,
        twinGroup: hw.twinGroup,
        reason,
      },
      aiConfidence: aiGuess?.confidence ?? 0,
      freeTieBoost,
      microDetailDelta: physics.microDetailDelta,
      physicsScore: physics.score,
    };
  });

  scored.sort((a, b) => {
    if (a.item.hardContradictions !== b.item.hardContradictions) {
      return a.item.hardContradictions - b.item.hardContradictions;
    }
    if (b.item.score !== a.item.score) return b.item.score - a.item.score;
    if (b.microDetailDelta !== a.microDetailDelta) return b.microDetailDelta - a.microDetailDelta;
    if (b.aiConfidence !== a.aiConfidence) return b.aiConfidence - a.aiConfidence;
    if (b.freeTieBoost !== a.freeTieBoost) return b.freeTieBoost - a.freeTieBoost;
    if (b.physicsScore !== a.physicsScore) return b.physicsScore - a.physicsScore;
    return a.item.contradictions.length - b.item.contradictions.length;
  });

  const top4 = scored.slice(0, 4).map((entry) => entry.item);

  // Cap physical twin ties and tight multi-model ties so confidence never claims certainty without a code.
  if (
    top4.length >= 2 &&
    top4[0].twinGroup &&
    top4[0].twinGroup === top4[1].twinGroup &&
    top4[0].score - top4[1].score < 0.10 &&
    top4[0].score > 0.64
  ) {
    const scale = 0.64 / top4[0].score;
    for (const item of top4) {
      item.score = Number(Math.max(0.05, item.score * scale).toFixed(3));
    }
  } else if (top4.length >= 3) {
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

export function determineScanCertainty(
  codeMatch: "exact" | "partial" | "none",
  candidates: { id: string; brand: string; modelName: string; score: number }[],
  features: Features,
  modelById: Map<string, ModelRow>,
): ScanCertainty {
  if (codeMatch === "exact" && candidates.length > 0) {
    return { status: "exact_code", uncertainReason: null, twinModels: [] };
  }
  if (!candidates.length) {
    return {
      status: "uncertain",
      uncertainReason: "Belum ada kandidat yang cocok di katalog. Ketik kode model atau pilih manual.",
      twinModels: [],
    };
  }

  const top = candidates[0];
  const topModel = modelById.get(top.id);
  const topTwinGroup = topModel ? deriveHardwareProfile(topModel).twinGroup : null;
  const twinModels = topTwinGroup
    ? candidates
        .filter((c) => {
          const m = modelById.get(c.id);
          return m && deriveHardwareProfile(m).twinGroup === topTwinGroup && top.score - c.score < 0.10;
        })
        .map((c) => `${c.brand} ${c.modelName}`)
    : [];

  if (hasAnyModification(features.modifications)) {
    const reasons: string[] = [];
    if (features.modifications?.hasCase) reasons.push("casing masih terpasang");
    if (features.modifications?.hasSkinOrSticker) reasons.push("ada skin/stiker menutupi bodi");
    if (features.modifications?.possibleAftermarketBack) reasons.push("kemungkinan tutup belakang pengganti/non-ori");
    return {
      status: "uncertain",
      uncertainReason: `Belum pasti karena ${reasons.join(", ")}. Lepaskan casing atau cek kode model tercetak.`,
      twinModels,
    };
  }

  if (features.verifierRejectedAll) {
    return {
      status: "uncertain",
      uncertainReason:
        features.mismatchExplanation ??
        "Belum pasti karena bentuk modul kamera atau bodi tidak cocok penuh dengan kandidat katalog.",
      twinModels,
    };
  }

  if (twinModels.length >= 2) {
    return {
      status: "uncertain",
      uncertainReason: `Belum pasti: ${twinModels.join(" / ")} adalah tipe kembar fisik (bodi & kamera sama). Pastikan lewat kode model di punggung bawah atau menu Tentang Ponsel.`,
      twinModels,
    };
  }

  if (top.score < 0.72 || (candidates.length >= 2 && top.score - candidates[1].score < 0.08)) {
    return {
      status: "uncertain",
      uncertainReason:
        "Belum pasti karena beberapa tipe memiliki ciri punggung mirip. Tambahkan foto dekat kamera/port bawah atau cek kode model.",
      twinModels,
    };
  }

  return { status: "confident", uncertainReason: null, twinModels: [] };
}

export function buildVerifiedExactCodeReason(
  model: ModelRow,
  detectedCode: string | null | undefined,
  features: Partial<Features> | null | undefined,
  printedHint?: string | null,
): string {
  const fullName = `${model.brand} ${model.model_name}`;
  const lead = detectedCode
    ? `Kode model ${detectedCode} cocok persis dengan ${fullName} di katalog.`
    : printedHint
      ? `Tulisan "${printedHint.slice(0, 40)}" pada foto cocok dengan ${fullName} di katalog.`
      : `Cocok persis dengan ${fullName} di katalog.`;

  const cues: string[] = [];
  if (features?.cameraCount) {
    const layoutText = features.cameraLayout ? ` (${features.cameraLayout.replaceAll("-", " ")})` : "";
    cues.push(`${features.cameraCount} lensa${layoutText}`);
  }
  if (features?.cameraShape) {
    cues.push(`modul ${shapeLabel(features.cameraShape)}`);
  }
  if (features?.fingerprintPosition === "tidak_ada") {
    cues.push("tanpa sidik jari belakang");
  } else if (features?.fingerprintPosition) {
    cues.push(`sidik jari ${shapeLabel(features.fingerprintPosition)}`);
  }
  if (features?.frameEdge) {
    cues.push(features.frameEdge === "flat" ? "tepi datar" : "tepi melengkung");
  }

  return cues.length > 0 ? `${lead} Ciri teramati: ${cues.join(", ")}.` : lead;
}

export function sanitizeBackOnlyObservations(features: Features, hasFramePortsPhoto: boolean): Features {
  // On back-only photos, side/in-display fingerprint and bottom port openings cannot be observed directly.
  // Also strip 'samping_modul': 0 Indonesian catalog models use a rear beside-lens pad, and VLMs confuse it with side FP.
  const fp = features.fingerprintPosition;
  const sanitizedFp =
    fp === "dalam_layar" ||
    fp === "samping_modul" ||
    (!hasFramePortsPhoto && fp === "samping_tombol_power")
      ? "tidak_ada"
      : fp;
  const sanitizedSideFp = hasFramePortsPhoto ? (features.sideFingerprint ?? null) : null;
  const sanitizedPort = hasFramePortsPhoto ? (features.portType ?? null) : null;
  const sanitizedJack = hasFramePortsPhoto ? (features.audioJack ?? null) : null;

  const frontScreenPattern =
    /\b(layar depan|bagian depan|tampilan depan|front screen|lock\s*screen|home\s*screen|punch[- ]hole)\b/i;
  const looksLikeFrontScreen =
    features.cameraVisible === false ||
    (Boolean(features.visualReasoning && frontScreenPattern.test(features.visualReasoning)) &&
      (features.cameraCount === null || features.cameraCount <= 1));

  // Discard impossible layout strings that contradict observed cameraCount (e.g. "2-horizontal" on a 3-lens phone).
  let sanitizedLayout = features.cameraLayout;
  if (features.cameraCount !== null && sanitizedLayout) {
    const layoutLead = Number(sanitizedLayout.match(/^(\d+)-/)?.[1]);
    if (
      Number.isFinite(layoutLead) &&
      layoutLead === 2 &&
      features.cameraCount >= 3 &&
      sanitizedLayout === "2-horizontal"
    ) {
      sanitizedLayout = null;
    }
  }

  return {
    ...features,
    cameraVisible: looksLikeFrontScreen ? false : features.cameraVisible,
    cameraLayout: sanitizedLayout,
    fingerprintPosition: sanitizedFp,
    sideFingerprint: sanitizedSideFp,
    portType: sanitizedPort,
    audioJack: sanitizedJack,
    ...(looksLikeFrontScreen
      ? {
          verifierRejectedAll: true,
          mismatchExplanation:
            features.mismatchExplanation ||
            "Foto menampilkan bagian depan (layar), bukan punggung HP. Balik HP lalu foto modul kamera belakang.",
        }
      : {}),
  };
}

export function reconcileExactCodeFeatures(
  features: Features,
  model: ModelRow,
  detectedCode: string | null | undefined,
  hasFramePortsPhoto: boolean,
  printedHint?: string | null,
): Features {
  const hw = deriveHardwareProfile(model);
  const fullName = `${model.brand} ${model.model_name}`;

  // On back-only photos, discard hallucinated port/audio jack guesses that conflict with the verified model.
  const nextPortType =
    !hasFramePortsPhoto && features.portType && features.portType !== hw.portType
      ? null
      : (features.portType ?? null);
  const nextAudioJack =
    !hasFramePortsPhoto && features.audioJack && features.audioJack !== hw.audioJack
      ? null
      : (features.audioJack ?? null);

  const reconciled: Features = {
    ...features,
    portType: nextPortType,
    audioJack: nextAudioJack,
    detectedBrand: model.brand,
    detectedModelName: fullName,
    ...(detectedCode ? { detectedCode } : {}),
  };

  return {
    ...reconciled,
    visualReasoning: buildVerifiedExactCodeReason(model, detectedCode, reconciled, printedHint),
  };
}
