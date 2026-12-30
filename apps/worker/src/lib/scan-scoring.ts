export type ModelRow = {
  id: string;
  brand: string;
  model_name: string;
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
  reason?: string;
};

export type Features = {
  cameraCount: number | null;
  cameraLayout: string | null;
  cameraShape: string | null;
  cameraPosition: string | null;
  cameraModuleWidthRatio: number | null;
  flashPosition: string | null;
  fingerprintPosition: string | null;
  detectedBrand: string | null;
  detectedCode: string | null;
  detectedModelName: string | null;
  ocrText: string | null;
  visualReasoning: string | null;
  rankedCandidates: AiCandidateGuess[];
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
  if (!clean || clean === "unknown" || clean === "tidak_terlihat") return null;
  if (clean === "tidak_ada") return false;
  if (REAR_FP_POSITIONS.has(clean)) return true;
  return null;
}

function shapeLabel(shape: string | null) {
  if (!shape) return "-";
  return shape.replaceAll("_", " ");
}

function layoutOrientation(layout: string | null) {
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
  if (!text || text === "null" || text === "unknown" || text === "tidak_terlihat" || text === "obscured") return null;
  if (text.includes("none") || text.includes("tidak") || text === "no" || text === "side" || text === "screen") {
    return "tidak_ada";
  }
  if (text.includes("inside") || text.includes("dalam_modul")) return "dalam_modul_kamera";
  if (text.includes("top_center") || text.includes("tengah_atas") || text.includes("upper")) return "tengah_atas";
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
  let earned = 0;
  let totalWeight = 0;
  let penalty = 0;
  let hardContradictions = 0;
  let maxAllowedScore = 0.94;
  const contradictions: string[] = [];
  const matchedCues: string[] = [];

  // 1. Back fingerprint sensor presence and position (highest discriminating physical signal).
  const expectedFp = model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
  const actualHasFp = hasBackFingerprint(features.fingerprintPosition);
  const expectedHasFp = hasBackFingerprint(expectedFp);
  if (actualHasFp !== null && expectedHasFp !== null) {
    totalWeight += 0.30;
    if (actualHasFp && !expectedHasFp) {
      hardContradictions += 1;
      penalty += 0.42;
      maxAllowedScore = Math.min(maxAllowedScore, 0.35);
      contradictions.push("katalog tanpa sidik jari belakang");
    } else if (!actualHasFp && expectedHasFp) {
      hardContradictions += 1;
      penalty += 0.34;
      maxAllowedScore = Math.min(maxAllowedScore, 0.42);
      contradictions.push("katalog memiliki sidik jari belakang");
    } else if (!actualHasFp && !expectedHasFp) {
      earned += 0.30;
      matchedCues.push("tanpa sidik jari belakang");
    } else {
      // Both have a physical back fingerprint sensor.
      const actualFp = features.fingerprintPosition!;
      if (actualFp === expectedFp) {
        earned += 0.30;
        matchedCues.push("sidik jari belakang cocok");
      } else if (REAR_CENTER_FP.has(actualFp) && REAR_CENTER_FP.has(expectedFp)) {
        // tengah_atas and tengah_punggung both describe a center rear fingerprint sensor.
        earned += 0.285;
        matchedCues.push("sidik jari tengah belakang");
      } else {
        earned += 0.14;
        penalty += 0.08;
        maxAllowedScore = Math.min(maxAllowedScore, 0.72);
        contradictions.push(`posisi sidik jari katalog ${shapeLabel(expectedFp)}`);
      }
    }
  }

  // 2. Camera module shape.
  if (features.cameraShape && model.camera_shape) {
    totalWeight += 0.22;
    if (features.cameraShape === model.camera_shape) {
      earned += 0.22;
      matchedCues.push(`modul ${shapeLabel(model.camera_shape)}`);
    } else if (
      (features.cameraShape === "kotak" && model.camera_shape === "persegi_panjang") ||
      (features.cameraShape === "persegi_panjang" && model.camera_shape === "kotak")
    ) {
      earned += 0.12;
      penalty += 0.05;
      maxAllowedScore = Math.min(maxAllowedScore, 0.78);
    } else {
      penalty += 0.18;
      maxAllowedScore = Math.min(maxAllowedScore, 0.54);
      contradictions.push(`modul kamera katalog ${shapeLabel(model.camera_shape)}, bukan ${shapeLabel(features.cameraShape)}`);
    }
  }

  // 3. Camera lens count.
  if (features.cameraCount !== null && model.camera_count > 0) {
    totalWeight += 0.18;
    const diff = Math.abs(features.cameraCount - model.camera_count);
    if (diff === 0) {
      earned += 0.18;
      matchedCues.push(`${model.camera_count} lensa`);
    } else if (diff === 1) {
      earned += 0.06;
      penalty += 0.09;
      maxAllowedScore = Math.min(maxAllowedScore, 0.68);
      contradictions.push(`katalog ${model.camera_count} lensa (terdeteksi ${features.cameraCount})`);
    } else {
      hardContradictions += 1;
      penalty += 0.24;
      maxAllowedScore = Math.min(maxAllowedScore, 0.44);
      contradictions.push(`jumlah lensa beda (${model.camera_count} vs ${features.cameraCount})`);
    }
  }

  // 4. Camera module position.
  if (features.cameraPosition && model.camera_position) {
    totalWeight += 0.13;
    if (features.cameraPosition === model.camera_position) {
      earned += 0.13;
    } else if (
      (features.cameraPosition === "tengah_atas" && model.camera_position === "tengah") ||
      (features.cameraPosition === "tengah" && model.camera_position === "tengah_atas")
    ) {
      earned += 0.11;
    } else {
      penalty += 0.12;
      maxAllowedScore = Math.min(maxAllowedScore, 0.64);
      contradictions.push(`posisi modul katalog ${shapeLabel(model.camera_position)}`);
    }
  }

  // 5. Camera layout orientation.
  if (features.cameraLayout && model.camera_layout) {
    totalWeight += 0.09;
    const actualOri = layoutOrientation(features.cameraLayout);
    const expectedOri = layoutOrientation(model.camera_layout);
    if (features.cameraLayout === model.camera_layout || (actualOri && actualOri === expectedOri)) {
      earned += 0.09;
      matchedCues.push(`susunan ${model.camera_layout.replace("-", " ")}`);
    } else {
      earned += 0.02;
      penalty += 0.09;
      maxAllowedScore = Math.min(maxAllowedScore, 0.72);
      contradictions.push(`susunan lensa katalog ${model.camera_layout.replace("-", " ")}`);
    }
  }

  // 6. Flash position & width ratio.
  if (features.flashPosition && model.flash_position) {
    totalWeight += 0.04;
    if (features.flashPosition === model.flash_position) earned += 0.04;
    else earned += 0.01;
  }
  if (features.cameraModuleWidthRatio !== null && model.camera_module_width_ratio !== null) {
    totalWeight += 0.04;
    const similarity = Math.max(0, 1 - Math.abs(features.cameraModuleWidthRatio - model.camera_module_width_ratio) / 0.35);
    earned += 0.04 * similarity;
  }

  let base = totalWeight > 0 ? earned / totalWeight : 0.35;
  base -= penalty;

  // Apply learned confusion/correction deltas only without letting them break hard physics caps.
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

  // If fewer than 2 physical features were visible, do not pretend to be highly confident.
  if (totalWeight < 0.35) {
    maxAllowedScore = Math.min(maxAllowedScore, 0.58);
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

    let fusedScore: number;
    if (aiGuess) {
      if (physics.hardContradictions > 0) {
        // Hard physics veto: LLM guess cannot override a physical contradiction (e.g. missing back fingerprint).
        const cappedAi = Math.min(aiGuess.confidence, physics.maxAllowedScore);
        fusedScore = Math.min(physics.maxAllowedScore, physics.score * 0.8 + cappedAi * 0.2);
      } else if (physics.contradictions.length > 0) {
        fusedScore = Math.min(physics.maxAllowedScore, physics.score * 0.65 + aiGuess.confidence * 0.35);
      } else {
        // Physically consistent: combine LLM visual recognition and catalog physics symmetrically.
        fusedScore = Math.min(0.91, aiGuess.confidence * 0.48 + physics.score * 0.52);
      }
    } else {
      fusedScore = Math.min(physics.maxAllowedScore, physics.score * 0.9);
    }

    const rounded = Number(Math.max(0.05, Math.min(physics.maxAllowedScore, fusedScore)).toFixed(3));

    let reason: string | undefined;
    if (physics.contradictions.length > 0) {
      reason = `Beda ciri: ${physics.contradictions.slice(0, 2).join(", ")}`;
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
      hardContradictions: physics.hardContradictions,
      contradictions: physics.contradictions,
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

  return ranked.slice(0, 4);
}
