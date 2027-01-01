import { Hono } from "hono";
import { z } from "zod";
import { collectAiGatewayPoolConfig } from "../lib/ai-skills/ai-gateway-pool";
import { getBrandFieldGuide } from "../lib/ai-skills/brand-field-guide";
import { collectGeminiKeys } from "../lib/ai-skills/gemini-vision";
import { getModelMicroProfile, scoreMicroDetailTieBreaker } from "../lib/ai-skills/micro-details-guide";
import { extractCodesFromText, findFuzzyCatalogCodeMatches } from "../lib/ai-skills/ocr-camera-text-skill";
import { buildShopMemoryBriefing } from "../lib/ai-skills/shop-memory-skill";
import {
  isQuotaExhaustedError,
  normalizeVerdict,
  parseJsonObject,
  runDualBrainStage1,
  runStage2Verifier,
  type VisionImageInput,
} from "../lib/ai-skills/vision-ensemble-skill";
import { checkRateLimit, incrementRateLimit, rateBucket, requireAuth, requireTrustedOrigin, shopIdOf } from "../lib/auth";
import { base64ToBytes, bytesToBase64, detectImageMime, sha256 } from "../lib/crypto";
import { fail, id, now, parseJson, signedFileUrl } from "../lib/http";
import { MAX_PHOTOS_PER_MODEL, saveSharedModelPhoto } from "../lib/model-photos";
import { getPhoto, putPhoto } from "../lib/photo-storage";
import {
  audioJackLabel,
  compareModelsDistinguishers,
  deriveHardwareProfile,
  determineScanCertainty,
  evaluateModelPhysics,
  hasBackFingerprint,
  isOcrCodePhysicallyCompatible,
  normalizeBackFinish,
  normalizeCameraStyle,
  normalizeCode,
  normalizeFingerprint,
  normalizeFrameEdge,
  normalizeLayout,
  normalizePosition,
  normalizeShape,
  portLabel,
  rankVisualCandidates,
  reconcileExactCodeFeatures,
  sanitizeBackOnlyObservations,
  type AiCandidateGuess,
  type Features,
  type ModelRow,
} from "../lib/scan-scoring";
import { listCompatibleSpareparts } from "./catalog";
import type { AppEnv } from "../types";

const scanJsonSchema = z
  .object({
    imageBase64: z.string().min(20),
    mimeType: z.string().trim().max(40).optional(),
    brandHint: z.string().trim().max(60).nullable().optional(),
    modelHint: z.string().trim().max(80).nullable().optional(),
    extraImages: z
      .array(
        z
          .object({
            role: z.enum(["camera_closeup", "frame_ports"]),
            imageBase64: z.string().min(20),
            mimeType: z.string().trim().max(40).optional(),
          })
          .strict(),
      )
      .max(2)
      .optional(),
  })
  .strict();

function normalizeBrandHint(value: unknown): string | null {
  const cleaned = String(value ?? "").trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === "tidak tahu" || lower === "lainnya" || lower === "semua" || lower === "auto") return null;
  return cleaned.slice(0, 60);
}

function brandMatches(modelBrand: string, hint: string): boolean {
  const b = modelBrand.toLowerCase();
  const h = hint.toLowerCase();
  if (b === h || b.includes(h) || h.includes(b)) return true;
  if ((h.includes("xiaomi") || h.includes("redmi")) && (b.includes("xiaomi") || b.includes("redmi"))) return true;
  if ((h.includes("iphone") || h.includes("apple")) && (b.includes("iphone") || b.includes("apple"))) return true;
  return false;
}

const GENERIC_SERIES_TOKENS = new Set([
  "galaxy",
  "redmi",
  "note",
  "spark",
  "hot",
  "smart",
  "camon",
  "pova",
  "reno",
  "find",
  "iphone",
  "phone",
  "mobile",
  "telepon",
  "seluler",
  "android",
  "ultra",
  "premium",
  "camera",
  "triple",
  "quad",
  "dual",
  "pro",
  "plus",
  "max",
  "lite",
  "mini",
  "neo",
  "play",
  "core",
  "prime",
  "edition",
  "4g",
  "5g",
]);

function modelNameScore(model: ModelRow, hint: string, strictOcr = false): number {
  const q = hint.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
  if (!q) return 0;
  const full = `${model.brand} ${model.model_name}`.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
  const nameOnly = model.model_name.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();

  const qTokens = q.split(/\s+/).filter(Boolean);
  const nonBrandTokens = qTokens.filter((t) => !brandMatches(model.brand, t));
  // Never match brand-only logo text (e.g. "SAMSUNG", "POCO", "vivo", "oppo", "Redmi", "Infinix").
  if (nonBrandTokens.length === 0) return 0;

  const specificTokens = nonBrandTokens.filter((t) => !GENERIC_SERIES_TOKENS.has(t));
  // Require at least one concrete model identifier (e.g. "a13", "11", "y21s", "x3") rather than a generic series name like "TECNO SPARK".
  if (specificTokens.length === 0) return 0;

  const cleanQ = nonBrandTokens.join(" ");
  const nameTokens = nameOnly.split(/\s+/).filter((t) => t.length >= 1 && !brandMatches(model.brand, t));
  if (!nameTokens.length) return 0;

  if (full === q || nameOnly === q || nameOnly === cleanQ) return 0.96;

  // Check exact whole-token sequence match of the full model name inside a longer sticker line (e.g. "iPhone 11 128G").
  const escapedName = nameOnly.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedFull = full.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wholeFullMatch = new RegExp(`(?:^|\\s)${escapedFull}(?:\\s|$)`).test(q);
  const wholeNameMatch =
    nameOnly.length >= 2 &&
    new RegExp(`(?:^|\\s)${escapedName}(?:\\s|$)`).test(q) &&
    (!strictOcr || qTokens.some((t) => brandMatches(model.brand, t)) || nameOnly.length >= 4);

  if (wholeFullMatch) return 0.95;
  if (wholeNameMatch) {
    // Avoid matching base model "11" at 0.94 if sticker actually specifies "11 Pro" or "11 Pro Max".
    const afterMatch = q.split(new RegExp(`(?:^|\\s)${escapedName}(?:\\s|$)`))[1]?.trim() ?? "";
    const qualifierNext = /^(pro|max|plus|ultra|lite|mini|fe|neo|s|c|x|i|se|5g)\b/i.test(afterMatch);
    return qualifierNext ? 0.72 : 0.94;
  }

  if (strictOcr) return 0;

  const hitCount = nameTokens.filter((t) => nonBrandTokens.includes(t)).length;
  const extraCount = nonBrandTokens.filter((t) => !nameTokens.includes(t) && !/^(4g|5g|64g|128g|256g|512g|202\d)$/i.test(t)).length;
  if (hitCount === nameTokens.length && extraCount === 0) return 0.91;
  if (hitCount === nameTokens.length) return 0.84;
  if (hitCount > 0 && specificTokens.some((t) => nameTokens.includes(t))) {
    const coverage = hitCount / Math.max(nameTokens.length, nonBrandTokens.length);
    if (coverage >= 0.6) return Number((0.68 + coverage * 0.16).toFixed(3));
  }
  return 0;
}

function buildRichShortlistBlock(models: ModelRow[], codeByModel: Map<string, string>): string {
  return models
    .map((m) => {
      const code = codeByModel.get(m.id) ?? "-";
      const hw = deriveHardwareProfile(m);
      return `${hw.summaryId} | kode:${code}`;
    })
    .join("\n");
}

type CandidateOut = {
  id: string;
  brand: string;
  modelName: string;
  code: string;
  score: number;
  reason?: string;
  referencePhotoUrl?: string | null;
};

type ClarificationQuestion = {
  id: string;
  key: string;
  text: string;
  options: string[];
  modelValues: Record<string, string>;
};

const correctionSchema = z
  .object({
    correctModelId: z.string().min(1).max(120),
    correctCode: z.string().trim().max(40).optional(),
  })
  .strict();

const confirmSchema = z
  .object({
    modelId: z.string().min(1).max(120),
  })
  .strict();

const clarificationSchema = z
  .object({
    answer: z.string().trim().max(160).nullable(),
  })
  .strict();

function parseVerificationOutput(
  value: unknown,
  allowedIds: Set<string>,
): {
  guesses: AiCandidateGuess[];
  rejectedAll: boolean;
  mismatchExplanation: string | null;
  verifierReasoning: string | null;
  correctedFeatures: Partial<Features>;
  correctedCode: string | null;
} {
  const parsed = parseJsonObject(value);
  const guesses: AiCandidateGuess[] = [];
  const seen = new Set<string>();

  const verifiedRaw = Array.isArray(parsed.verifiedMatches ?? parsed.verified_matches ?? parsed.candidates)
    ? ((parsed.verifiedMatches ?? parsed.verified_matches ?? parsed.candidates) as unknown[])
    : [];
  for (const item of verifiedRaw.slice(0, 6)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const idVal = String(rec.id ?? rec.modelId ?? "").trim();
    if (!idVal || !allowedIds.has(idVal) || seen.has(idVal)) continue;
    seen.add(idVal);
    const conf = Number(rec.confidence ?? rec.score ?? 0.55);
    guesses.push({
      id: idVal,
      confidence: Number.isFinite(conf) ? Math.max(0.05, Math.min(0.92, conf)) : 0.55,
      verdict: normalizeVerdict(rec.verdict) ?? "possible",
      reason: rec.reason ? String(rec.reason).trim().slice(0, 150) : undefined,
    });
  }

  const rejectedRaw = Array.isArray(parsed.rejectedIds ?? parsed.rejected_ids)
    ? ((parsed.rejectedIds ?? parsed.rejected_ids) as unknown[])
    : [];
  for (const item of rejectedRaw.slice(0, 12)) {
    const idVal =
      typeof item === "string"
        ? item.trim()
        : item && typeof item === "object"
          ? String((item as Record<string, unknown>).id ?? "").trim()
          : "";
    if (!idVal || !allowedIds.has(idVal) || seen.has(idVal)) continue;
    seen.add(idVal);
    const reason =
      item && typeof item === "object" && (item as Record<string, unknown>).reason
        ? String((item as Record<string, unknown>).reason).trim().slice(0, 140)
        : "kamera atau bodi tidak sesuai foto";
    guesses.push({ id: idVal, confidence: 0.18, verdict: "mismatch", reason });
  }

  const cfRaw = (parsed.correctedFeatures ?? parsed.corrected_features) as Record<string, unknown> | undefined;
  const correctedFeatures: Partial<Features> = {};
  if (cfRaw && typeof cfRaw === "object") {
    const count = Number(cfRaw.cameraCount ?? cfRaw.camera_count);
    if (Number.isFinite(count) && count >= 1 && count <= 10) correctedFeatures.cameraCount = Math.round(count);
    const style = normalizeCameraStyle(cfRaw.cameraStyle ?? cfRaw.camera_style);
    if (style) correctedFeatures.cameraStyle = style;
    const shape = normalizeShape(cfRaw.cameraShape ?? cfRaw.camera_shape);
    if (shape) correctedFeatures.cameraShape = shape;
    const layout = normalizeLayout(cfRaw.cameraLayout ?? cfRaw.camera_layout);
    if (layout) correctedFeatures.cameraLayout = layout;
    const pos = normalizePosition(cfRaw.cameraPosition ?? cfRaw.camera_position);
    if (pos) correctedFeatures.cameraPosition = pos;
    const fp = normalizeFingerprint(cfRaw.fingerprintPosition ?? cfRaw.fingerprint_position);
    if (fp) correctedFeatures.fingerprintPosition = fp;
    const edge = normalizeFrameEdge(cfRaw.frameEdge ?? cfRaw.frame_edge);
    if (edge) correctedFeatures.frameEdge = edge;
    const finish = normalizeBackFinish(cfRaw.backFinish ?? cfRaw.back_finish);
    if (finish) correctedFeatures.backFinish = finish;
    const colorRaw = String(cfRaw.backColor ?? cfRaw.back_color ?? "").trim();
    if (colorRaw) correctedFeatures.backColor = colorRaw.slice(0, 80);
    const microRaw = String(cfRaw.microDetails ?? cfRaw.micro_details ?? "").trim();
    if (microRaw) correctedFeatures.microDetails = microRaw.slice(0, 220);
  }

  const mismatchRaw = String(parsed.mismatchExplanation ?? parsed.mismatch_explanation ?? "").trim();
  const reasoningRaw = String(parsed.visualSummary ?? parsed.visual_summary ?? parsed.reasoning ?? "").trim();
  const correctedCode = normalizeCode(
    parsed.correctedCode ?? parsed.corrected_code ?? cfRaw?.detectedCode ?? cfRaw?.detected_code,
  );
  const hasAnyPositive = guesses.some((g) => g.verdict !== "mismatch");
  const rejectedAll = Boolean(parsed.noneMatch ?? parsed.none_match) || (!hasAnyPositive && guesses.length > 0);

  return {
    guesses,
    rejectedAll,
    mismatchExplanation: mismatchRaw ? mismatchRaw.slice(0, 220) : null,
    verifierReasoning: reasoningRaw ? reasoningRaw.slice(0, 240) : null,
    correctedFeatures,
    correctedCode,
  };
}

type ParsedVerification = {
  guesses: AiCandidateGuess[];
  rejectedAll: boolean;
  mismatchExplanation: string | null;
  verifierReasoning: string | null;
  correctedFeatures: Partial<Features>;
  correctedCode: string | null;
};

function mergeStage2Verifications(primary: ParsedVerification, secondary: ParsedVerification): ParsedVerification {
  if (primary.rejectedAll && !secondary.rejectedAll && secondary.guesses.some((g) => g.verdict !== "mismatch")) {
    return {
      ...secondary,
      correctedFeatures: { ...primary.correctedFeatures, ...secondary.correctedFeatures },
      correctedCode: secondary.correctedCode ?? primary.correctedCode,
    };
  }
  if (!primary.rejectedAll && secondary.rejectedAll) {
    // Primary found valid candidates while secondary rejected all: keep primary cautiously as 'possible'.
    return {
      ...primary,
      guesses: primary.guesses.map((g) =>
        g.verdict === "strong_match"
          ? { ...g, verdict: "possible", confidence: Number(Math.min(0.65, g.confidence).toFixed(3)) }
          : g,
      ),
    };
  }

  const byId = new Map<string, AiCandidateGuess>();
  for (const g of primary.guesses) byId.set(g.id, { ...g });

  for (const s of secondary.guesses) {
    const p = byId.get(s.id);
    if (!p) {
      if (s.verdict !== "mismatch") {
        byId.set(s.id, {
          ...s,
          verdict: s.verdict === "strong_match" ? "possible" : s.verdict,
          confidence: Number(Math.min(0.68, s.confidence * 0.9).toFixed(3)),
        });
      } else {
        byId.set(s.id, s);
      }
      continue;
    }

    if (p.verdict === "strong_match" && s.verdict === "strong_match") {
      p.confidence = Number(Math.min(0.91, Math.max(p.confidence, s.confidence) + 0.04).toFixed(3));
      p.reason = p.reason ? `Sepakat 2 AI: ${p.reason}`.slice(0, 150) : s.reason;
    } else if (p.verdict === "mismatch" && s.verdict === "strong_match") {
      p.verdict = "possible";
      p.confidence = Number(Math.min(0.62, s.confidence * 0.78).toFixed(3));
      p.reason = s.reason ?? p.reason;
    } else if (p.verdict === "strong_match" && s.verdict === "mismatch") {
      p.verdict = "possible";
      p.confidence = Number(Math.min(0.64, p.confidence * 0.80).toFixed(3));
    } else if (p.verdict !== "mismatch" && s.verdict !== "mismatch") {
      p.confidence = Number(Math.min(0.86, (p.confidence + s.confidence) / 2 + 0.02).toFixed(3));
      if (p.verdict === "possible" && s.verdict === "strong_match") {
        p.verdict = "strong_match";
      }
    }
  }

  const guesses = [...byId.values()];
  const hasPositive = guesses.some((g) => g.verdict !== "mismatch");
  return {
    guesses,
    rejectedAll: (primary.rejectedAll && secondary.rejectedAll) || (!hasPositive && guesses.length > 0),
    mismatchExplanation: primary.mismatchExplanation ?? secondary.mismatchExplanation,
    verifierReasoning: primary.verifierReasoning ?? secondary.verifierReasoning,
    correctedFeatures: { ...secondary.correctedFeatures, ...primary.correctedFeatures },
    correctedCode:
      primary.correctedCode && secondary.correctedCode && primary.correctedCode === secondary.correctedCode
        ? primary.correctedCode
        : (primary.correctedCode ?? secondary.correctedCode),
  };
}

const questionDefinitions: Record<
  string,
  { title: string; valueOf: (model: ModelRow) => string | null }
> = {
  camera_mp: {
    title: "Tulisan angka megapiksel (MP) di dekat kamera belakang?",
    valueOf: (model) => {
      const mp = getModelMicroProfile(model.brand, model.model_name)?.mainCameraMp;
      return mp ? `${mp}MP` : null;
    },
  },
  key_island: {
    title: "Apakah tombol volume/power di samping kanan punya tonjolan bingkai (Key Island)?",
    valueOf: (model) => {
      const ki = getModelMicroProfile(model.brand, model.model_name)?.hasKeyIsland;
      if (ki === undefined) return null;
      return ki ? "Ada tonjolan Key Island" : "Bingkai rata tanpa Key Island";
    },
  },
  frame_edge: {
    title: "Bentuk pinggir bodi/layar HP ini datar kotak atau melengkung?",
    valueOf: (model) => (deriveHardwareProfile(model).frameEdge === "flat" ? "Datar kotak" : "Melengkung"),
  },
  port_type: {
    title: "Jenis lubang cas (port) HP ini apa?",
    valueOf: (model) => portLabel(deriveHardwareProfile(model).portType),
  },
  fingerprint_position: {
    title: "Di mana letak sensor sidik jari HP ini?",
    valueOf: (model) => {
      if (model.has_back_fingerprint_sensor || (model.fingerprint_position && model.fingerprint_position !== "tidak_ada")) {
        return model.fingerprint_position ?? "tengah_atas";
      }
      const fpType = deriveHardwareProfile(model).fingerprintType;
      if (fpType === "samping") return "samping_tombol_power";
      if (fpType === "dalam_layar") return "dalam_layar";
      return "tidak_ada";
    },
  },
  audio_jack: {
    title: "Ada lubang jack audio 3.5mm? Di mana posisinya?",
    valueOf: (model) => audioJackLabel(deriveHardwareProfile(model).audioJack),
  },
  camera_shape: {
    title: "Bagaimana bentuk modul kameranya?",
    valueOf: (model) => model.camera_shape,
  },
  camera_position: {
    title: "Modul kameranya berada di posisi mana?",
    valueOf: (model) => model.camera_position,
  },
  flash_position: {
    title: "Posisi lampu flash-nya ada di mana?",
    valueOf: (model) => model.flash_position,
  },
  camera_count: {
    title: "Berapa jumlah lensa kamera di punggung HP?",
    valueOf: (model) => (model.camera_count > 0 ? String(model.camera_count) : null),
  },
  official_color: {
    title: "Warna dan tekstur punggung aslinya paling sesuai dengan mana?",
    valueOf: (model) => {
      const colors = getModelMicroProfile(model.brand, model.model_name)?.officialColors;
      return colors?.length ? colors.slice(0, 3).join(" / ") : null;
    },
  },
};

function makeQuestions(
  models: ModelRow[],
  frequentPair: { a: ModelRow; b: ModelRow } | null,
): ClarificationQuestion[] {
  const result: ClarificationQuestion[] = [];
  if (frequentPair) {
    const labelA = `${frequentPair.a.brand} ${frequentPair.a.model_name}`;
    const labelB = `${frequentPair.b.brand} ${frequentPair.b.model_name}`;
    result.push({
      id: id(),
      key: "direct_model_choice",
      text: "Model ini sering tertukar, mana yang sedang Anda pegang?",
      options: [labelA, labelB],
      modelValues: { [frequentPair.a.id]: labelA, [frequentPair.b.id]: labelB },
    });
  }
  if (models.length < 2) return result;
  const topModels = models.slice(0, 3);
  for (const [key, definition] of Object.entries(questionDefinitions)) {
    if (result.length >= 3) break;
    const entries = topModels.map((model) => [model.id, definition.valueOf(model)] as const);
    if (entries.some(([, value]) => !value)) continue;
    const modelValues = Object.fromEntries(entries) as Record<string, string>;
    const options = [...new Set(Object.values(modelValues))];
    if (options.length > 1) {
      result.push({
        id: id(),
        key,
        text: definition.title,
        options,
        modelValues,
      });
    }
  }
  return result;
}

function extensionFor(mime: string) {
  if (/png/i.test(mime)) return "png";
  if (/webp/i.test(mime)) return "webp";
  return "jpg";
}

export const scanRoutes = new Hono<AppEnv>();
scanRoutes.use("*", requireAuth);

scanRoutes.get("/scans/lookup-code", async (c) => {
  const raw = new URL(c.req.url).searchParams.get("code") ?? "";
  const code = normalizeCode(raw);
  if (!code || code.length < 2) {
    fail(422, "CODE_REQUIRED", "Masukkan minimal 2 karakter kode model.");
  }
  const exact = await c.env.DB.prepare(
    "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code)=?1 LIMIT 1",
  )
    .bind(code)
    .first<{ id: string; brand: string; model_name: string; code: string }>();
  const shopId = shopIdOf(c.get("user"));
  if (exact) {
    const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, exact.id, shopId);
    return c.json({
      data: {
        code,
        codeMatch: "exact" as const,
        unregisteredCode: false,
        candidates: [{ id: exact.id, brand: exact.brand, modelName: exact.model_name, code: exact.code, score: 0.99 }],
        compatibleSpareparts,
      },
    });
  }

  const partial = await c.env.DB.prepare(
    "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code) LIKE ?1 OR ?2 LIKE '%' || UPPER(c.code) || '%' LIMIT 10",
  )
    .bind(`%${code}%`, code)
    .all<{ id: string; brand: string; model_name: string; code: string }>();

  const candidates = partial.results.map((item) => ({
    id: item.id,
    brand: item.brand,
    modelName: item.model_name,
    code: item.code,
    score: 0.78,
  }));
  const compatibleSpareparts = candidates[0] ? await listCompatibleSpareparts(c.env.DB, candidates[0].id, shopId) : [];

  return c.json({
    data: {
      code,
      codeMatch: candidates.length ? ("partial" as const) : ("none" as const),
      unregisteredCode: candidates.length === 0,
      candidates,
      compatibleSpareparts,
    },
  });
});

scanRoutes.post("/scans", requireTrustedOrigin, async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let bytes: Uint8Array;
  let mimeType = "image/jpeg";
  let brandHint: string | null = null;
  let modelHint: string | null = null;
  const extraVisionImages: VisionImageInput[] = [];
  let extraHashSalt = "";

  if (contentType.includes("application/json")) {
    const input = await parseJson(c, scanJsonSchema);
    try {
      bytes = base64ToBytes(input.imageBase64);
    } catch {
      fail(422, "INVALID_IMAGE", "Data foto tidak valid. Ambil foto ulang lalu coba lagi.");
    }
    if (bytes.byteLength === 0) fail(422, "FILE_REQUIRED", "Pilih foto bagian belakang HP.");
    if (bytes.byteLength > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 8 MB.");
    const detectedMain = detectImageMime(bytes);
    if (!detectedMain) fail(415, "UNSUPPORTED_IMAGE", "Format isi foto tidak valid. Gunakan JPG, PNG, atau WebP asli.");
    mimeType = detectedMain;
    brandHint = normalizeBrandHint(input.brandHint);
    modelHint = input.modelHint?.trim().slice(0, 80) || null;
    for (const extra of input.extraImages ?? []) {
      let extraBytes: Uint8Array;
      try {
        extraBytes = base64ToBytes(extra.imageBase64);
      } catch {
        fail(422, "INVALID_IMAGE", "Data foto tambahan tidak valid.");
      }
      if (extraBytes.byteLength === 0 || extraBytes.byteLength > 8 * 1024 * 1024) {
        fail(413, "FILE_TOO_LARGE", "Ukuran foto tambahan maksimal 8 MB.");
      }
      const detectedExtra = detectImageMime(extraBytes);
      if (!detectedExtra) fail(415, "UNSUPPORTED_IMAGE", "Format isi foto tambahan tidak valid. Gunakan JPG, PNG, atau WebP asli.");
      extraHashSalt += `|${extra.role}:${extraBytes.byteLength}:${extraBytes[0] ?? 0}:${extraBytes[extraBytes.byteLength - 1] ?? 0}`;
      extraVisionImages.push({
        role: extra.role,
        dataUri: `data:${detectedExtra};base64,${bytesToBase64(extraBytes)}`,
      });
    }
  } else {
    const form = await c.req.raw.formData();
    const file = form.get("file");
    if (!(file instanceof File)) fail(422, "FILE_REQUIRED", "Pilih foto bagian belakang HP.");
    if (file.size > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 8 MB.");
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) fail(415, "UNSUPPORTED_IMAGE", "Gunakan foto JPG, PNG, atau WebP.");
    bytes = new Uint8Array(await file.arrayBuffer());
    const detectedMain = detectImageMime(bytes);
    if (!detectedMain) fail(415, "UNSUPPORTED_IMAGE", "Format isi foto tidak valid. Gunakan JPG, PNG, atau WebP asli.");
    mimeType = detectedMain;
    brandHint = normalizeBrandHint(form.get("brandHint"));
    const rawModelHint = String(form.get("modelHint") ?? "").trim();
    modelHint = rawModelHint ? rawModelHint.slice(0, 80) : null;
  }

  const user = c.get("user");
  const shopId = shopIdOf(user);
  const rawPhotoHash = await sha256(bytes);
  const hintBytes = new TextEncoder().encode(`|v17|${brandHint ?? ""}|${modelHint ?? ""}${extraHashSalt}`);
  const combined = new Uint8Array(bytes.byteLength + hintBytes.byteLength);
  combined.set(bytes, 0);
  combined.set(hintBytes, bytes.byteLength);
  const photoHash = await sha256(combined);

  // Match previously corrected or confirmed scans by raw image bytes across all accounts (including deleted contributors).
  const confirmedMatch = await c.env.DB.prepare(
    "SELECT id,user_id,image_key,candidates,confidence,detected_code,code_match,camera_features,match_method,predicted_model_id,confirmed_model_id,is_corrected,raw_photo_hash FROM scan_logs WHERE confirmed_model_id IS NOT NULL AND (raw_photo_hash=?1 OR photo_hash=?2) ORDER BY CASE WHEN user_id=?3 THEN 1 ELSE 0 END DESC, is_corrected DESC, created_at DESC LIMIT 1",
  )
    .bind(rawPhotoHash, photoHash, user.id)
    .first<Record<string, unknown>>();

  if (confirmedMatch && confirmedMatch.confirmed_model_id) {
    const confirmedId = String(confirmedMatch.confirmed_model_id);
    const [confirmedModel, primaryCodeRow, compatibleSpareparts] = await Promise.all([
      c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
        .bind(confirmedId)
        .first<{ id: string; brand: string; model_name: string }>(),
      c.env.DB.prepare("SELECT MIN(code) AS primary_code FROM phone_model_codes WHERE phone_model_id=?1")
        .bind(confirmedId)
        .first<{ primary_code: string | null }>(),
      listCompatibleSpareparts(c.env.DB, confirmedId, shopId),
    ]);
    if (confirmedModel) {
      if (!confirmedMatch.raw_photo_hash) {
        await c.env.DB.prepare("UPDATE scan_logs SET raw_photo_hash=?1 WHERE id=?2")
          .bind(rawPhotoHash, confirmedMatch.id)
          .run();
      }
      const isCorrected = Number(confirmedMatch.is_corrected ?? 0) === 1;
      const reason = isCorrected
        ? "Cocok dengan foto yang sebelumnya sudah dikoreksi dan tersimpan di database bersama."
        : "Cocok dengan foto yang sebelumnya sudah dikonfirmasi di database bersama.";
      const previousCandidates = JSON.parse(String(confirmedMatch.candidates ?? "[]")) as CandidateOut[];
      const confirmedCandidate: CandidateOut = {
        id: confirmedModel.id,
        brand: confirmedModel.brand,
        modelName: confirmedModel.model_name,
        code: primaryCodeRow?.primary_code ?? "",
        score: 1,
        reason,
      };
      const candidates = [
        confirmedCandidate,
        ...previousCandidates.filter((item) => item.id !== confirmedModel.id).slice(0, 3),
      ];
      let resultScanLogId = String(confirmedMatch.id);
      if (String(confirmedMatch.user_id ?? "") !== user.id) {
        resultScanLogId = id();
        await c.env.DB.prepare(
          "INSERT INTO scan_logs (id,image_key,photo_hash,raw_photo_hash,detected_code,code_match,camera_features,match_method,layout_score,predicted_model_id,confirmed_model_id,is_corrected,confidence,candidates,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,1,?9,?9,?10,1,?11,?12,?13)",
        )
          .bind(
            resultScanLogId,
            confirmedMatch.image_key,
            photoHash,
            rawPhotoHash,
            confirmedMatch.detected_code ?? null,
            confirmedMatch.code_match ?? "none",
            confirmedMatch.camera_features ?? null,
            confirmedMatch.match_method ?? "camera",
            confirmedModel.id,
            isCorrected ? 1 : 0,
            JSON.stringify(candidates),
            user.id,
            now(),
          )
          .run();
      }
      const storedFeatures = confirmedMatch.camera_features
        ? (JSON.parse(String(confirmedMatch.camera_features)) as Partial<Features>)
        : null;
      return c.json({
        data: {
          scanLogId: resultScanLogId,
          imageKey: confirmedMatch.image_key,
          imageUrl: await signedFileUrl(String(confirmedMatch.image_key), c.env.JWT_SECRET),
          brandHint: brandHint ?? confirmedModel.brand,
          certainty: "confident" as const,
          uncertainReason: null,
          twinModels: [],
          modifications: storedFeatures?.modifications ?? null,
          detectedCode: confirmedMatch.detected_code ?? (primaryCodeRow?.primary_code || null),
          codeMatch: confirmedMatch.code_match ?? "none",
          unregisteredCode: false,
          features: storedFeatures,
          ocrText: storedFeatures?.ocrText ?? null,
          visualReasoning: storedFeatures?.visualReasoning ?? null,
          matchMethod: confirmedMatch.match_method,
          confidence: 1,
          reason,
          candidates,
          questions: [],
          compatibleSpareparts,
          manualRequired: false,
          reused: true,
        },
      });
    }
  }

  // Also match back photos uploaded directly into the shared phone_model_photos table by any account.
  const refPhotoMatch = await c.env.DB.prepare(
    "SELECT id,phone_model_id,image_key FROM phone_model_photos WHERE photo_hash=?1 ORDER BY is_primary DESC, created_at DESC LIMIT 1",
  )
    .bind(rawPhotoHash)
    .first<{ id: string; phone_model_id: string; image_key: string }>();

  if (refPhotoMatch) {
    const [matchedModel, primaryCodeRow, compatibleSpareparts] = await Promise.all([
      c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
        .bind(refPhotoMatch.phone_model_id)
        .first<{ id: string; brand: string; model_name: string }>(),
      c.env.DB.prepare("SELECT MIN(code) AS primary_code FROM phone_model_codes WHERE phone_model_id=?1")
        .bind(refPhotoMatch.phone_model_id)
        .first<{ primary_code: string | null }>(),
      listCompatibleSpareparts(c.env.DB, refPhotoMatch.phone_model_id, shopId),
    ]);
    if (matchedModel) {
      const reason = "Cocok dengan foto belakang yang tersimpan di database bersama Cloudflare.";
      const refUrl = await signedFileUrl(refPhotoMatch.image_key, c.env.JWT_SECRET);
      const candidates: CandidateOut[] = [
        {
          id: matchedModel.id,
          brand: matchedModel.brand,
          modelName: matchedModel.model_name,
          code: primaryCodeRow?.primary_code ?? "",
          score: 1,
          reason,
          ...(refUrl ? { referencePhotoUrl: refUrl } : {}),
        },
      ];
      const reusedScanId = id();
      await c.env.DB.prepare(
        "INSERT INTO scan_logs (id,image_key,photo_hash,raw_photo_hash,detected_code,code_match,camera_features,match_method,layout_score,predicted_model_id,matched_photo_id,confirmed_model_id,is_corrected,confidence,candidates,user_id,created_at) VALUES (?1,?2,?3,?4,?5,'none',NULL,'camera',1,?6,?7,?6,0,1,?8,?9,?10)",
      )
        .bind(
          reusedScanId,
          refPhotoMatch.image_key,
          photoHash,
          rawPhotoHash,
          primaryCodeRow?.primary_code ?? null,
          matchedModel.id,
          refPhotoMatch.id,
          JSON.stringify(candidates),
          user.id,
          now(),
        )
        .run();
      return c.json({
        data: {
          scanLogId: reusedScanId,
          imageKey: refPhotoMatch.image_key,
          imageUrl: refUrl,
          brandHint: brandHint ?? matchedModel.brand,
          certainty: "confident" as const,
          uncertainReason: null,
          twinModels: [],
          modifications: null,
          detectedCode: primaryCodeRow?.primary_code || null,
          codeMatch: "none" as const,
          unregisteredCode: false,
          features: null,
          ocrText: null,
          visualReasoning: null,
          matchMethod: "camera" as const,
          confidence: 1,
          reason,
          candidates,
          questions: [],
          compatibleSpareparts,
          manualRequired: false,
          reused: true,
        },
      });
    }
  }

  const duplicate = await c.env.DB.prepare(
    "SELECT id,image_key,candidates,confidence,detected_code,code_match,camera_features,match_method,predicted_model_id,confirmed_model_id FROM scan_logs WHERE user_id=?1 AND photo_hash=?2 AND confirmed_model_id IS NULL ORDER BY created_at DESC LIMIT 1",
  )
    .bind(user.id, photoHash)
    .first<Record<string, unknown>>();
  if (
    duplicate &&
    (duplicate.match_method === "code" ||
      (duplicate.match_method !== "manual" && Number(duplicate.confidence ?? 0) >= 0.72))
  ) {
    const candidates = JSON.parse(String(duplicate.candidates ?? "[]")) as CandidateOut[];
    const topModelId = String(duplicate.predicted_model_id ?? candidates[0]?.id ?? "");
    const storedFeatures = duplicate.camera_features ? (JSON.parse(String(duplicate.camera_features)) as Partial<Features>) : null;
    const [compatibleSpareparts, pendingQuestions] = await Promise.all([
      topModelId ? listCompatibleSpareparts(c.env.DB, topModelId, shopId) : Promise.resolve([]),
      c.env.DB.prepare("SELECT id,question_key,question_text,options FROM scan_clarifications WHERE scan_log_id=?1 AND answer IS NULL")
        .bind(duplicate.id)
        .all<{ id: string; question_key: string; question_text: string; options: string }>(),
    ]);
    return c.json({
      data: {
        scanLogId: duplicate.id,
        imageKey: duplicate.image_key,
        imageUrl: await signedFileUrl(String(duplicate.image_key), c.env.JWT_SECRET),
        brandHint: brandHint ?? storedFeatures?.detectedBrand ?? null,
        detectedCode: duplicate.detected_code,
        codeMatch: duplicate.code_match ?? "none",
        unregisteredCode: Boolean(duplicate.detected_code) && duplicate.code_match === "none",
        features: storedFeatures,
        ocrText: storedFeatures?.ocrText ?? null,
        visualReasoning: storedFeatures?.visualReasoning ?? null,
        matchMethod: duplicate.match_method,
        confidence: duplicate.confidence,
        candidates,
        questions: pendingQuestions.results.map((q) => ({
          id: q.id,
          key: q.question_key,
          text: q.question_text,
          options: JSON.parse(q.options) as string[],
        })),
        compatibleSpareparts,
        manualRequired: candidates.length === 0 || duplicate.match_method === "manual",
        reused: true,
      },
    });
  }

  const scanBucket = await rateBucket("scan-ai", user.id);
  await checkRateLimit(c, scanBucket, 40);
  await incrementRateLimit(c, scanBucket);

  const scanId = id();
  const imageKey = `scan_${user.id}_${scanId}.${extensionFor(mimeType)}`;
  const timestamp = now();

  const [modelsRes, allCodeRowsRes, confusionsRes, correctionsRes] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM phone_models ORDER BY is_popular_id DESC,brand,model_name LIMIT 1000").all<ModelRow>(),
    c.env.DB.prepare("SELECT phone_model_id, code FROM phone_model_codes ORDER BY code").all<{
      phone_model_id: string;
      code: string;
    }>(),
    c.env.DB.prepare("SELECT wrong_model_id,correct_model_id,wrong_count,last_camera_features FROM model_confusions").all<{
      wrong_model_id: string;
      correct_model_id: string;
      wrong_count: number;
      last_camera_features: string | null;
    }>(),
    c.env.DB.prepare("SELECT wrong_model_id,correct_model_id,camera_features FROM scan_corrections WHERE applied=1 ORDER BY created_at DESC LIMIT 200").all<{
      wrong_model_id: string | null;
      correct_model_id: string;
      camera_features: string | null;
    }>(),
    putPhoto(c.env, imageKey, bytes, mimeType, { userId: user.id, scanId, ...(brandHint ? { brandHint } : {}) }),
  ]);

  const allModels = modelsRes.results;
  const modelById = new Map(allModels.map((model) => [model.id, model]));
  const allCatalogCodes = allCodeRowsRes.results;
  const codeByModel = new Map<string, string>();
  for (const row of allCatalogCodes) {
    if (!codeByModel.has(row.phone_model_id)) codeByModel.set(row.phone_model_id, row.code);
  }

  let features: Features = {
    cameraVisible: null,
    cameraCount: null,
    cameraLayout: null,
    cameraShape: null,
    cameraStyle: null,
    cameraPosition: null,
    cameraModuleWidthRatio: null,
    flashPosition: null,
    fingerprintPosition: null,
    frameEdge: null,
    backColor: null,
    backDesign: null,
    microDetails: null,
    detectedBrand: brandHint,
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: null,
    freeModelGuesses: [],
    rankedCandidates: [],
    verifierRan: false,
    verifierRejectedAll: false,
    mismatchExplanation: null,
  };
  let aiAvailable = true;
  let aiQuotaExhausted = false;
  let aiModelTag = "offline-d1";
  let ensembleDisagreements: string[] = [];
  const activeSkills: string[] = ["hierarki-bukti", "panduan-fisik-merek", "ocr-stiker-kamera"];
  if (extraVisionImages.length > 0) activeSkills.push("multi-foto-detail");
  const dataUri = `data:${mimeType};base64,${bytesToBase64(bytes)}`;
  const visionImages: VisionImageInput[] = [{ role: "full_back", dataUri }, ...extraVisionImages];

  const aiGateway = collectAiGatewayPoolConfig(c.env);
  const geminiKeys = collectGeminiKeys(c.env);
  const brandGuide = getBrandFieldGuide(brandHint);
  const shopMemory = buildShopMemoryBriefing(confusionsRes.results, modelById, brandHint);
  if (shopMemory) activeSkills.push("memori-koreksi-toko");
  if (aiGateway) activeSkills.push("ai-gateway-multi-provider");
  else if (geminiKeys.length > 0) activeSkills.push("gemini-multi-key");

  try {
    const stage1System = [
      "You are a master Indonesian smartphone repair technician performing forensic hardware identification from 1 to 3 photos.",
      "ROTATION & 2-TIER COLOR/MICRO-DETAIL RULE: Always orient yourself to the PHONE'S OWN upright top-to-bottom axis even if the photo is rotated 90 or 180 degrees. On dark/black backs, inspect faint camera island edges and dark rear fingerprint pads carefully so dark islands are not missed. NEVER let body color override hard camera geometry, rear fingerprint, or ports (one model ships in 3-6 colors and lighting shifts tint). HOWEVER, DO observe and report exact backColor and microDetails because among visually similar sibling models, official exclusive colorways, back textures, camera MP stamps, and small frame accents are decisive tie-breakers!",
      "FOLLOW THIS STRICT EVIDENCE HIERARCHY (strongest first; NEVER be fooled by protective cases!):",
      "1) [STRONGEST] TEXT & MODEL CODE: Read EVERY legible character on back Postel/KOMINFO stickers ('Tipe:', 'Model:', 'CPHxxxx', 'SM-xxxx', 'RMXxxxx', 'Vxxxx', '22/23/24xxxxxx', 'Mxxxx', 'Xxxx'), tiny regulatory text at the bottom back, and text near camera lenses ('13MP', '32MP', '48MP', '50MP', '64MP', '108MP', '200MP', 'OIS', 'ULTRA', 'PREMIUM', '1:1.8-2.4 ASPH', 'AI TRIPLE CAMERA', 'QUAD CAMERA', 'ZEISS', 'LEICA', 'Innovative AI Camera'). CRITICAL OCR RULE: ONLY set detectedCode when EVERY SINGLE CHARACTER/DIGIT is sharply legible in the photo (double-check confusing digits like 3 vs 8 vs 9, 5 vs 6, 0 vs O)! If a sticker or code is blurry, washed out, or partially unreadable, you MUST set detectedCode: null; NEVER guess or autocomplete a model code from memory! Put all clearly legible text in ocrText, camera text in cameraText, exact legible model name in detectedModelName (null if not literally printed on the phone or sticker; NEVER invent a marketing model name from a code!). A brand LOGO only proves brand, NEVER model!",
      "2) [SECOND] CAMERA MODULE (judge orientation relative to the PHONE'S OWN TOP-TO-BOTTOM axis even if the photo is rotated 90 or 180 degrees!): FIRST check whether the photo shows the BACK of the phone or the FRONT SCREEN (display/lock screen/home screen/punch-hole selfie camera). If it shows the FRONT SCREEN instead of the back camera plate, you MUST set cameraVisible: false, cameraCount: null, freeModelGuesses: [], and explain in visualReasoning that the photo shows the front screen, not the back! Otherwise set cameraVisible: true. Count real lenses (for 3-ring boba designs like Tecno Spark/Infinix Hot 40/Realme C51-C63 where 2 lenses + 1 identical-size ring flash form a triangle, set cameraCount: 3 and cameraLayout: '3-segitiga'; for 2x2 plates with 3 lenses + 1 circular Active Halo flash or quad flash like Infinix Note 40/Note 40 Pro/Note 30/Redmi Note 14/POCO X6, set cameraCount: 3 and cameraLayout: '3-kotak'). Choose cameraStyle CAREFULLY: 'slim_pill_horizontal' = thin horizontal pill with 2 side-by-side lenses across the top (OPPO F9/A5s/A12/A3s, Realme C1/C2); 'slim_pill_vertical' = thin vertical pill; 'two_big_rings' = ONLY modern 2022-2025 giant protruding dual circles (OPPO A18/A38/A57/A58/A78, Vivo Y16/Y17s/Y27, Realme C55/C67); NEVER use two_big_rings for small compact islands (Vivo Y15s/Y12s) or slim pills!; 'frameless_rings' = separate lenses protruding directly from the back with NO island bump (Samsung A04-A55/A13/A32, Redmi 12/13, Realme C61/Note 60, POCO M6 Pro); 'square_island' = rounded square or wide metallic square/rectangular camera plate (iPhone 11-15, Infinix Hot 40/40i/40 Pro/Smart 8, Infinix Note 40/Note 40 Pro wide metallic 2x2 plate with circular Active Halo ring, Infinix Note 30/30 Pro, Tecno Spark 10/20, Realme C51-C63, Samsung A12); 'octagonal_island' = metallic chamfered 8-sided octagonal camera island (ONLY Infinix Note 50/50 Pro; NEVER use octagonal_island for rounded-square 3-ring boba cameras like Hot 40i/Smart 8 or wide rectangular Note 40 plates!); 'rectangular_island' = tall vertical rectangle bump (Vivo Y21s/Y20/Y15s/V30/Y28, Redmi Note 10/11, Realme C35/C65/C75, OPPO A53/A54); 'center_circle' = large circular camera module at TOP CENTER (POCO X3 NFC/Pro, Redmi A3/14C, Redmi 9 halo, Tecno Spark 30C, itel RS4/S24, OPPO Reno 12 F); 'corner_circle' = large circular camera module OFF-CENTER at TOP LEFT (Tecno Camon 30/Spark 30 Pro, Vivo V30e, Realme 11, itel S23/S23+); 'wide_visor' = full-width horizontal bar/plate across top (POCO M3/M4/M5/X5/X6, Tecno Pova 6). Check cameraLayout carefully: '2-horizontal' (side by side left-to-right), '2-vertikal' (stacked top-to-bottom), '2-diagonal' (slanted corner-to-corner like iPhone 13/14/15), '3-vertikal', '3-segitiga', '3-kotak' (2x2 grid of 3 lenses + flash), '4-kotak', '4-vertikal', '4-l'. Note exact flash vs 4th-lens order on 4-lens Samsung phones (A13 has small 4th lens ABOVE flash; A32 has flash ABOVE small 4th lens). Also set cameraShape ('pil', 'kotak', 'persegi_panjang', 'bulat'), lensSizePattern ('tunggal', 'semua_sama', '1_besar_lainnya_kecil', '2_ring_besar', '3_ring_besar_segitiga'), cameraPosition ('kiri_atas', 'tengah_atas', 'kanan_atas', 'tengah'), flashPosition ('dalam_modul', 'samping_kanan', 'samping_kiri', 'atas_modul', 'bawah_modul').",
      "3) [THIRD] FRAME, PORTS & FINGERPRINT: CRITICAL PORT & FINGERPRINT RULE: Set portType ('usb_c', 'micro_usb', 'lightning') and audioJack ('bawah', 'atas', 'tidak_ada') ONLY if the bare bottom/top port opening or 3.5mm hole is directly, unobstructedly visible in a frame_ports photo. On a back-only photo, ALWAYS set portType: null, audioJack: null, and sideFingerprint: null; NEVER guess portType or in-display/side fingerprint from memory! For fingerprintPosition on a back-only photo, ONLY use what is visibly on the rear backplate: 'tengah_atas' (oval/round pad in upper center back), 'dalam_modul_kamera' (round pad embedded inside/bottom of the camera strip like Redmi 9/10C/12C/Infinix Smart 7), 'tidak_ada' (smooth back with NO rear fingerprint pad), or null if obscured/cropped. NEVER output 'dalam_layar', 'samping_tombol_power', or 'samping_modul' from a back-only photo!",
      "4) [FOURTH] BODY SHAPE, BACK COLOR & MICRO-DETAILS (TIE-BREAKER FOR SIMILAR MODELS!): Set frameEdge ('flat' boxy edges vs 'curved' rounded edges, or null), backFinish ('glossy', 'matte', 'glass', 'textured', or null), backColor (concise Indonesian color & material description, e.g. 'hijau tua kulit vegan', 'kuning cerah', 'emas berkilau', 'biru muda gradasi', 'ungu tua', 'hitam matte'), and microDetails (list EVERY tiny distinguishing detail visible: exact MP stamp like '50MP'/'108MP'/'13MP', Samsung 'Key Island' raised button bulge on the right side frame vs flat frame without Key Island, iPhone black LiDAR dot vs no LiDAR, frosted matte glass vs glossy glass, vegan leather texture/stitching, two-tone top-glossy/bottom-matte split, vertical ribbed lines, horizontal wave lines, diamond/polygon pattern, gold camera bezel rim, silver top-lens ring, silver bottom flash bar, extra small sensor dot above ring flash, red tally dot, Active Halo 4-LED ring, Aura Light square/circle, Dynamic Light ring, logo position/orientation).",
      "5) [MODIFICATION CHECK]: Report protective case (hasCase), full garskin/vinyl skin/wrap or large sticker obscuring the camera or back texture (hasSkinOrSticker; do NOT set hasSkinOrSticker: true for a small plain white repair-bench paper label/barcode tag on the lower back when the camera module and original back texture are completely exposed!), or possible non-original replacement back (possibleAftermarketBack) in modifications: { hasCase, hasSkinOrSticker, possibleAftermarketBack, note }.",
      "6) FREE RECALL & HONESTY: List up to 4 likely Indonesian models in freeModelGuesses: [{ name, confidence (0.1-0.90), reason }]. Keep confidence <= 0.65 for physical twins without a sharply legible model code or decisive physical micro-detail.",
      "7) Write 1-2 concise Indonesian sentences in visualReasoning referencing direct visual observations (legible code/MP text, camera module shape/lenses/accents, rear fingerprint, body edge, texture/finish, and distinguishing color/micro-details when relevant). NEVER claim or guess which marketing model name a model code belongs to inside visualReasoning (the database verifies codes separately).",
      "Return ONLY valid JSON with keys: detectedBrand, detectedCode, detectedModelName, ocrText, cameraText, cameraVisible, cameraCount, cameraStyle, cameraShape, cameraLayout, lensSizePattern, cameraPosition, cameraModuleWidthRatio, flashPosition, portType, audioJack, sideFingerprint, fingerprintPosition, frameEdge, backFinish, backColor, backDesign, microDetails, modifications, freeModelGuesses, visualReasoning.",
    ].join(" ");

    const stage1User = [
      brandHint
        ? `Teknisi memberi tahu merek HP ini: "${brandHint}".`
        : "Merek HP belum dipilih teknisi. Deteksi merek dari logo atau ciri kamera & bodi.",
      modelHint ? `Catatan tambahan dari teknisi: "${modelHint}".` : "",
      `Jumlah foto yang dikirim: ${visionImages.length} (${visionImages.map((img) => img.role).join(", ")}).`,
      brandGuide,
      shopMemory,
      "Analisis semua foto sesuai urutan bukti terkuat dan kembalikan HANYA objek JSON valid tanpa markdown.",
    ]
      .filter(Boolean)
      .join("\n\n");

    const ensemble = await runDualBrainStage1(
      c.env.AI,
      visionImages,
      stage1System,
      stage1User,
      24_000,
      geminiKeys,
      undefined,
      aiGateway,
    );
    aiModelTag = ensemble.modelTag;
    features = sanitizeBackOnlyObservations(
      ensemble.features,
      extraVisionImages.some((img) => img.role === "frame_ports"),
    );
    ensembleDisagreements = ensemble.disagreements;
    if (ensemble.modelsUsed.length >= 2) {
      activeSkills.push("konsensus-2-ai");
    }
  } catch (err) {
    aiAvailable = false;
    aiQuotaExhausted = isQuotaExhaustedError(err);
  }

  const effectiveBrand = brandHint ?? features.detectedBrand ?? null;
  const effectiveBrandModels = effectiveBrand
    ? allModels.filter((model) => brandMatches(model.brand, effectiveBrand))
    : allModels;
  const poolModels = effectiveBrandModels.length > 0 ? effectiveBrandModels : allModels;

  let codeMatch: "exact" | "partial" | "none" = "none";
  let method: "code" | "camera" | "manual" = "camera";
  let matchedPhotoId: string | null = null;
  let matched: { id: string; brand: string; model_name: string; code: string; score: number; reason?: string }[] = [];

  const manualCodeList = [
    ...extractCodesFromText(modelHint ?? ""),
    ...(normalizeCode(modelHint) ? [normalizeCode(modelHint)!] : []),
  ].filter((code, idx, arr) => code.length >= 2 && arr.indexOf(code) === idx);

  const aiCandidateCodes = [
    ...(features.detectedCode ? [features.detectedCode] : []),
    ...(features.secondaryDetectedCode ? [features.secondaryDetectedCode] : []),
    ...extractCodesFromText(features.ocrText ?? ""),
  ].filter((code, idx, arr) => code.length >= 2 && arr.indexOf(code) === idx);

  const codeHintModelIds: string[] = [];
  const ocrRejectedWarnings: string[] = [];
  const allowAiCodeShortCircuit =
    features.codeConsensus === "confirmed" ||
    features.codeConsensus === "primary_only" ||
    !features.codeConsensus;

  // 1) Manual modelHint codes always take immediate priority.
  for (const candidateCode of manualCodeList) {
    if (matched.length) break;
    const exact = await c.env.DB.prepare(
      "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code)=?1 LIMIT 1",
    )
      .bind(candidateCode)
      .first<{ id: string; brand: string; model_name: string; code: string }>();
    if (exact) {
      codeMatch = "exact";
      method = "code";
      matched = [{ ...exact, score: 0.99, reason: `Kode model ${exact.code} cocok persis di database` }];
      if (!features.detectedCode) features.detectedCode = exact.code;
      break;
    }
    const partial = await c.env.DB.prepare(
      "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code) LIKE ?1 OR ?2 LIKE '%' || UPPER(c.code) || '%' LIMIT 10",
    )
      .bind(`${candidateCode}%`, candidateCode)
      .all<{ id: string; brand: string; model_name: string; code: string }>();
    const scopedPartial = effectiveBrand
      ? partial.results.filter((item) => brandMatches(item.brand, effectiveBrand))
      : partial.results;
    const usePartial = scopedPartial.length ? scopedPartial : partial.results;
    if (usePartial.length) {
      codeMatch = "partial";
      method = "code";
      matched = usePartial.slice(0, 4).map((item) => ({
        ...item,
        score: 0.85,
        reason: `Cocok kode parsial ${item.code}`,
      }));
    }
  }

  // 2) Physics-gated AI OCR lookup: prevent 1-digit misreads (e.g. CPH2591 -> CPH2531) from matching wrong hardware,
  // and resolve OCR conflicts when exactly one candidate code matches real D1 hardware cleanly.
  if (!matched.length && aiCandidateCodes.length > 0) {
    const validExactAiHits: { id: string; brand: string; model_name: string; code: string }[] = [];
    const partialAiCandidates: { id: string; brand: string; model_name: string; code: string; score: number }[] = [];

    for (const candidateCode of aiCandidateCodes) {
      const exact = await c.env.DB.prepare(
        "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code)=?1 LIMIT 1",
      )
        .bind(candidateCode)
        .first<{ id: string; brand: string; model_name: string; code: string }>();
      if (exact) {
        const exactModel = modelById.get(exact.id);
        const brandOk = !effectiveBrand || !exactModel || brandMatches(exactModel.brand, effectiveBrand);
        const physCheck = exactModel
          ? isOcrCodePhysicallyCompatible(features, exactModel, confusionsRes.results, correctionsRes.results)
          : { compatible: true, reason: null };

        if (brandOk && physCheck.compatible) {
          if (!validExactAiHits.some((h) => h.id === exact.id)) validExactAiHits.push(exact);
        } else {
          const reasonDetail = !brandOk
            ? `merek katalog ${exact.brand} berbeda dengan ${effectiveBrand}`
            : (physCheck.reason ?? "ciri fisik tidak cocok");
          ocrRejectedWarnings.push(
            `Kode terbaca "${exact.code}" merujuk ke ${exact.brand} ${exact.model_name}, tetapi BERTENTANGAN fisik (${reasonDetail}). Kemungkinan 1 digit stiker salah baca; periksa ulang digit pada foto!`,
          );
        }
        continue;
      }

      const partial = await c.env.DB.prepare(
        "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code) LIKE ?1 OR ?2 LIKE '%' || UPPER(c.code) || '%' LIMIT 10",
      )
        .bind(`${candidateCode}%`, candidateCode)
        .all<{ id: string; brand: string; model_name: string; code: string }>();
      const scopedPartial = effectiveBrand
        ? partial.results.filter((item) => brandMatches(item.brand, effectiveBrand))
        : partial.results;
      const usePartial = scopedPartial.length ? scopedPartial : partial.results;
      for (const item of usePartial.slice(0, 4)) {
        const model = modelById.get(item.id);
        const physCheck = model
          ? isOcrCodePhysicallyCompatible(features, model, confusionsRes.results, correctionsRes.results)
          : { compatible: true, reason: null };
        if (!physCheck.compatible) continue;
        const featureBoost = model
          ? evaluateModelPhysics(features, model, confusionsRes.results, correctionsRes.results).score * 0.2
          : 0;
        if (!partialAiCandidates.some((p) => p.id === item.id)) {
          partialAiCandidates.push({
            ...item,
            score: Number(Math.min(0.95, 0.74 + featureBoost).toFixed(3)),
          });
        }
      }

      // Physics-gated 1-character fuzzy Postel/model code recovery (e.g. CPH2289 -> CPH2269 on glare/blur).
      if (!usePartial.length) {
        const fuzzyHits = findFuzzyCatalogCodeMatches(candidateCode, allCatalogCodes, 4);
        const compatibleFuzzy: string[] = [];
        for (const fHit of fuzzyHits) {
          const fModel = modelById.get(fHit.phone_model_id);
          if (!fModel) continue;
          if (effectiveBrand && !brandMatches(fModel.brand, effectiveBrand)) continue;
          const physCheck = isOcrCodePhysicallyCompatible(features, fModel, confusionsRes.results, correctionsRes.results);
          if (!physCheck.compatible) continue;
          if (!codeHintModelIds.includes(fModel.id)) codeHintModelIds.push(fModel.id);
          compatibleFuzzy.push(`${fHit.code} (${fModel.brand} ${fModel.model_name})`);
        }
        if (compatibleFuzzy.length > 0) {
          ocrRejectedWarnings.push(
            `Stiker terbaca "${candidateCode}" (tidak persis di katalog). Kode katalog yang beda 1 karakter dan fisiknya cocok: ${compatibleFuzzy.join(", ")}. Periksa ulang digit stiker di foto!`,
          );
          activeSkills.push("pemulihan-ocr-1-karakter");
        }
      }
    }

    if (validExactAiHits.length === 1) {
      const winner = validExactAiHits[0];
      const conflictResolved = features.codeConsensus === "conflict" || features.codeConsensus === "secondary_only";
      codeMatch = "exact";
      method = "code";
      matched = [
        {
          ...winner,
          score: conflictResolved ? 0.98 : 0.99,
          reason: `Kode model ${winner.code} cocok persis di database dan terverifikasi fisik`,
        },
      ];
      features.detectedCode = winner.code;
    } else if (validExactAiHits.length > 1) {
      for (const hit of validExactAiHits) {
        if (!codeHintModelIds.includes(hit.id)) codeHintModelIds.push(hit.id);
      }
      features.detectedCode = null;
    } else if (ocrRejectedWarnings.length > 0) {
      // Every exact OCR code contradicted physical hardware; clear false code and let Stage 2 inspect cleanly.
      features.detectedCode = null;
    } else if (partialAiCandidates.length > 0) {
      if (allowAiCodeShortCircuit) {
        partialAiCandidates.sort((a, b) => b.score - a.score);
        codeMatch = "partial";
        method = "code";
        matched = partialAiCandidates.slice(0, 4).map((item) => ({
          ...item,
          reason: `Cocok kode parsial ${item.code}`,
        }));
      } else {
        for (const item of partialAiCandidates.slice(0, 2)) {
          if (!codeHintModelIds.includes(item.id)) codeHintModelIds.push(item.id);
        }
      }
    }
  }

  // Only short-circuit by printed model name from manual modelHint or actual printed sticker OCR text (never unprinted AI guesses).
  const ocrLower = (features.ocrText ?? "").toLowerCase();
  const detectedNamePrinted = Boolean(
    features.detectedModelName &&
      features.detectedModelName.trim().length >= 3 &&
      ocrLower.includes(features.detectedModelName.trim().toLowerCase()),
  );
  const strictNameHints: { text: string; strictOcr: boolean }[] = [
    ...(modelHint && modelHint.trim().length >= 2 ? [{ text: modelHint.trim(), strictOcr: false }] : []),
    ...(detectedNamePrinted && features.detectedModelName ? [{ text: features.detectedModelName.trim(), strictOcr: true }] : []),
    ...(features.ocrText && features.ocrText.trim().length >= 4 ? [{ text: features.ocrText.trim(), strictOcr: true }] : []),
  ];
  if (!matched.length && strictNameHints.length > 0) {
    const scoredByName = new Map<string, { id: string; brand: string; model_name: string; code: string; score: number; reason?: string }>();
    for (const hint of strictNameHints) {
      for (const model of poolModels) {
        const s = modelNameScore(model, hint.text, hint.strictOcr);
        if (s < 0.88) continue;
        const prev = scoredByName.get(model.id);
        if (!prev || s > prev.score) {
          scoredByName.set(model.id, {
            id: model.id,
            brand: model.brand,
            model_name: model.model_name,
            code: codeByModel.get(model.id) ?? "",
            score: s,
            reason: `Cocok dengan tulisan tercetak "${hint.text.slice(0, 36)}"`,
          });
        }
      }
    }
    const byName = [...scoredByName.values()].sort((a, b) => b.score - a.score).slice(0, 4);
    if (byName.length) {
      method = "code";
      codeMatch = byName[0].score >= 0.92 ? "exact" : "partial";
      matched = byName;
    }
  }

  let topContradictions: string[] = [];
  if (!matched.length && aiAvailable && features.cameraVisible !== false) {
    const freeMatchedMap = new Map<string, AiCandidateGuess>();
    const combinedFreeGuesses = [
      ...(features.detectedModelName
        ? [{ name: features.detectedModelName, confidence: 0.72, reason: "Deteksi awal AI" }]
        : []),
      ...(features.freeModelGuesses ?? []),
    ];
    for (const freeGuess of combinedFreeGuesses) {
      let bestModel: ModelRow | null = null;
      let bestNameScore = 0;
      for (const model of poolModels) {
        const s = modelNameScore(model, freeGuess.name, false);
        if (s > bestNameScore) {
          bestNameScore = s;
          bestModel = model;
        }
      }
      if (bestModel && bestNameScore >= 0.74) {
        const existing = freeMatchedMap.get(bestModel.id);
        if (!existing || freeGuess.confidence > existing.confidence) {
          freeMatchedMap.set(bestModel.id, {
            id: bestModel.id,
            confidence: freeGuess.confidence,
            reason: freeGuess.reason,
          });
        }
      }
    }

    const physicsSorted = poolModels
      .map((model) => ({
        model,
        physics: evaluateModelPhysics(features, model, confusionsRes.results, correctionsRes.results),
      }))
      .sort((a, b) => {
        if (a.physics.hardContradictions !== b.physics.hardContradictions) {
          return a.physics.hardContradictions - b.physics.hardContradictions;
        }
        return b.physics.score - a.physics.score;
      });

    const SHORTLIST_MAX = 24;
    const shortlist: ModelRow[] = [];
    const shortlistIds = new Set<string>();
    const addShortlist = (m: ModelRow | undefined, limit: number) => {
      if (!m || shortlistIds.has(m.id) || shortlist.length >= limit) return;
      shortlist.push(m);
      shortlistIds.add(m.id);
    };

    for (const idKey of codeHintModelIds) {
      addShortlist(modelById.get(idKey), SHORTLIST_MAX);
    }
    const seedTwinGroups = new Set<string>();
    for (const idKey of freeMatchedMap.keys()) {
      const m = modelById.get(idKey);
      if (m) {
        addShortlist(m, 8);
        const tg = deriveHardwareProfile(m).twinGroup;
        if (tg) seedTwinGroups.add(tg);
      }
    }
    // Pull physical twin siblings into the shortlist so twin families are compared fairly in Stage 2.
    if (seedTwinGroups.size > 0) {
      for (const m of poolModels) {
        if (shortlist.length >= 13) break;
        const tg = deriveHardwareProfile(m).twinGroup;
        if (tg && seedTwinGroups.has(tg)) addShortlist(m, 13);
      }
    }
    // Pull shop confusion-memory counterparts for seeded candidates so previously confused models are compared side-by-side.
    for (const existing of [...shortlist]) {
      for (const pair of confusionsRes.results) {
        if (shortlist.length >= 16) break;
        if (pair.wrong_model_id === existing.id) addShortlist(modelById.get(pair.correct_model_id), 16);
        if (pair.correct_model_id === existing.id) addShortlist(modelById.get(pair.wrong_model_id), 16);
      }
    }
    // Micro-detail recall slot: ensure models matching legible MP / Key Island / texture / signature color enter Stage 2.
    const microRecall = poolModels
      .filter((m) => !shortlistIds.has(m.id))
      .map((m) => ({ model: m, delta: scoreMicroDetailTieBreaker(features, m.brand, m.model_name).delta }))
      .filter((item) => item.delta >= 0.04)
      .sort((a, b) => b.delta - a.delta);
    for (const item of microRecall.slice(0, 3)) {
      addShortlist(item.model, 19);
    }
    for (const item of physicsSorted) {
      if (shortlist.length >= 20) break;
      addShortlist(item.model, 20);
    }
    // Dark-color and rotation safety net: include models matching lens count (+/-1 on 3-4 lens modules) + rear FP even if Stage-1 style/shape was noisy.
    const observedRearFp = hasBackFingerprint(features.fingerprintPosition);
    if (features.cameraCount !== null && shortlist.length < SHORTLIST_MAX) {
      for (const item of physicsSorted) {
        if (shortlist.length >= SHORTLIST_MAX) break;
        const m = item.model;
        if (shortlistIds.has(m.id)) continue;
        const modelRearFp = hasBackFingerprint(
          m.fingerprint_position ?? (m.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada"),
        );
        const tolerance = features.cameraCount >= 3 ? 1 : 0;
        const countMatches = Math.abs(m.camera_count - features.cameraCount) <= tolerance;
        const fpOk = observedRearFp === null || modelRearFp === null || observedRearFp === modelRearFp;
        if (countMatches && fpOk) addShortlist(m, SHORTLIST_MAX);
      }
    }
    for (const item of physicsSorted) {
      if (shortlist.length >= SHORTLIST_MAX) break;
      addShortlist(item.model, SHORTLIST_MAX);
    }

    const hasFramePortsInput = extraVisionImages.some((img) => img.role === "frame_ports");

    if (shortlist.length > 0) {
      try {
        const shortlistText = buildRichShortlistBlock(shortlist, codeByModel);
        const stage2Images: VisionImageInput[] = [...visionImages];

        const hasObservedCodeInPhoto =
          ocrRejectedWarnings.length > 0 ||
          features.codeConsensus === "conflict" ||
          extractCodesFromText(features.ocrText ?? "").length > 0;

        const stage2System = [
          "You are a STRICT forensic visual QA auditor verifying smartphone models from real repair-shop photos against concrete catalog distinguishers AND micro-details.",
          "ROTATION & 2-TIER COLOR/MICRO-DETAIL RULE: If the photo is rotated 90 or 180 degrees, mentally align the phone upright (camera at top, logo near bottom) BEFORE judging lens layout and position. NEVER let color override hard camera geometry, lens layout, rear fingerprint, or ports! HOWEVER, once 2 or more sibling/twin candidates match the same camera geometry, ACTIVELY inspect every small distinguishing detail (detail mikro) and official colorway palette listed in each candidate's row to tell them apart: camera MP stamp ('13MP'/'32MP'/'48MP'/'50MP'/'64MP'/'108MP'), back texture/pattern (vegan leather, vertical stripes, horizontal wave lines, diamond polygon cut, two-tone top-glossy/bottom-matte, frosted matte glass vs glossy glass), small frame/camera accents (Samsung Key Island raised button bulge vs flat frame, brushed aluminum frame with antenna lines vs plastic frame, iPhone LiDAR sensor dot vs no LiDAR, gold/silver camera rims, silver bottom flash bar, extra sensor dot above ring flash, red rangefinder dot, Active Halo 4-LED ring vs plain quad flash, logo placement), AND official exclusive colorways (e.g. Vintage Green vegan leather -> Note 40 Pro vs Note 40; Glowing Gold -> OPPO A38 vs A18; Sunset Orange leather -> OPPO A77s vs A57; Yellow + Key Island -> Galaxy A15/A25 vs A14/A16; Leather Blue -> Realme C63; Deep Purple -> iPhone 14 Pro; Desert Titanium -> iPhone 16 Pro; Galaxy White -> Infinix Smart 8 vs Hot 40)!",
          "LOOK DIRECTLY AT THE PHOTO(S) WITH FRESH EYES: Compare the real photo against EVERY candidate's distinguishing traits: (1) camera island silhouette (wide metallic 2x2 rectangular plate spanning ~72% width with circular 4-LED Active Halo star-ring bottom-right on Infinix Note 40 / Note 40 Pro vs glossy 2x2 plate with small square/quad LED flash WITHOUT Active Halo ring on Infinix Note 30 / Note 30 Pro vs narrower rounded-square 3-ring boba triangle on Infinix Hot 40i/Hot 40/Smart 8 vs chamfered 8-sided octagonal metallic island on Infinix Note 50 / Note 50 Pro; compact dark island on Vivo Y15s/Y12s vs 2 huge protruding rings on Y16/Y17s; off-center top-left circle on Tecno Camon 30/Spark 30 Pro/Vivo V30e/itel S23+ vs center circle on Tecno Spark 30C/Redmi 14C/POCO X3; slim horizontal pill vs vertical pill vs frameless rings vs wide visor), exact lens count, 2D lens orientation, relative lens sizes, flash vs 4th lens color/order (bright white LED flash vs dark black 4th lens on Samsung A13/A32), and signature micro-details; (2) rear fingerprint pad presence & location; (3) body edge (flat vs curved), surface texture, and official colorway match among twins.",
          "Rules:",
          "- NEVER invent or guess from memory which model a code (CPHxxxx, SM-xxxx, RMXxxxx, Vxxxx, Xxxxx) belongs to, and NEVER copy a code from the catalog 'kode:' column into correctedCode unless those exact characters are visibly printed on a physical sticker/backplate in the PHOTO itself! Set correctedCode to null whenever no model code is physically printed in the photo.",
          hasFramePortsInput
            ? "- A frame/ports photo IS attached: actively verify USB-C vs Micro-USB vs Lightning, 3.5mm audio jack, and side power-button fingerprint!"
            : "- BACK-ONLY PHOTO RULE: No side/bottom edge photo is attached. NEVER reject a candidate because of side fingerprint ('samping'), in-display fingerprint ('dalam_layar'), USB-C vs Micro-USB, or 3.5mm audio jack, because those CANNOT be seen from a back-only photo!",
          "- Set verdict = 'strong_match' ONLY if camera module + lens orientation/sizes + visible rear fingerprint + body edge ALL clearly match AND it is NOT obscured by a case/skin/aftermarket backdoor (confidence 0.74-0.88).",
          "- For physical twins (tagged KEMBAR:...) without a printed code: FIRST check whether concrete visible micro-details (exact MP text, Key Island bulge, LiDAR dot, vegan leather / diamond cut / vertical stripe / two-tone / frosted matte glass, gold rim, or an official exclusive colorway that the sibling does NOT ship in) clearly separate them! If a clear physical micro-detail or exclusive colorway + texture separates them (e.g. Infinix Note 40 Pro Vintage Green vegan leather curved vs Note 40 flat; OPPO A12 diamond-polygon vs OPPO A5s smooth; iPhone 15 frosted matte vs iPhone 13/14 glossy; OPPO A38 Glowing Gold vs OPPO A18 Glowing Blue; Samsung A15 Yellow + Key Island vs A14 ribbed without Key Island; Hot 40 Pro 108MP vs Smart 8 13MP), rank the matching model HIGHER ('strong_match' or higher 'possible') and explain the exact micro-detail in reason! If the photo is a shared generic color (e.g. plain black) with NO visible separating micro-detail, be honest: keep matching twins as 'possible' (confidence <= 0.65) and note that the model code is needed.",
          "- Put any candidate whose visible camera bump, lens count/orientation, rear fingerprint, body edge, or legible MP stamp clearly DOES NOT match into rejectedIds with a concise Indonesian reason!",
          "- ALWAYS return correctedFeatures with YOUR OWN verified visual observation from the photo: { cameraCount, cameraStyle, cameraShape, cameraLayout, cameraPosition, fingerprintPosition ('tengah_atas' if oval/round rear pad is visible on backplate, 'dalam_modul_kamera' if round pad sits inside camera strip, 'tidak_ada' if the backplate is smooth with NO rear fingerprint pad, or null ONLY if obscured; NEVER output 'dalam_layar', 'samping_tombol_power', or 'samping_modul' on a back-only photo!), frameEdge, backFinish, backColor, microDetails }.",
          "- If the photo shows the FRONT SCREEN (display/lock screen/home screen) instead of the back camera module, OR if NONE match the real camera & body in the photos, set noneMatch: true, verifiedMatches: [], and explain honestly in mismatchExplanation.",
          "Return ONLY valid JSON with keys: verifiedMatches ([{ id, verdict, confidence, reason }]), rejectedIds ([{ id, reason }]), correctedFeatures, correctedCode (ONLY if physically printed in photo, else null), noneMatch (boolean), mismatchExplanation (string or null), visualSummary (1 Indonesian sentence referencing physical geometry, legible text, texture, and any decisive color/micro-detail).",
        ]
          .filter(Boolean)
          .join(" ");

        const stage2BrandGuide = getBrandFieldGuide(effectiveBrand);
        const stage2Memory = buildShopMemoryBriefing(confusionsRes.results, modelById, effectiveBrand);
        const ocrUncertain =
          features.codeConsensus === "conflict" ||
          features.codeConsensus === "secondary_only" ||
          ocrRejectedWarnings.length > 0;
        const stage1GuessesLine = (features.freeModelGuesses ?? []).length
          ? `Catatan awal Stage-1 (cek ulang langsung di foto, jangan buang bila modul kamera memang cocok): ${(features.freeModelGuesses ?? [])
              .slice(0, 3)
              .map((g) => `${g.name} (${Math.round(g.confidence * 100)}%)`)
              .join(", ")}`
          : "";
        const stage2User = [
          "Periksa foto HP pelanggan secara teliti (geometri kamera/bodi selalu nomor 1; lalu cek detail mikro seperti tulisan MP, tekstur punggung, tonjolan Key Island/LiDAR/bingkai kamera, serta warna resmi khas untuk membedakan tipe kembar yang bentuknya mirip) lalu bandingkan dengan daftar kandidat katalog di bawah.",
          stage1GuessesLine,
          features.backColor || features.microDetails
            ? `Catatan warna & detail mikro Stage-1 (cek ulang langsung di foto): warna="${features.backColor ?? "-"}", detail="${features.microDetails ?? "-"}"`
            : "",
          ocrRejectedWarnings.length
            ? `PERINGATAN VALIDASI OCR:\n${ocrRejectedWarnings.map((w) => `- ${w}`).join("\n")}\nCocokkan digit stiker yang TERLIHAT DI FOTO langsung dengan kolom 'kode:' pada daftar kandidat di bawah.`
            : features.codeConsensus === "conflict" && features.detectedCode && features.secondaryDetectedCode
              ? `PERINGATAN OCR: 2 AI membaca kode berbeda (${features.detectedCode} vs ${features.secondaryDetectedCode}). Periksa ulang digit pembeda pada stiker/tulisan punggung langsung di foto dan cocokkan HANYA dengan kolom 'kode:' di daftar kandidat; jika digit pembeda terlalu buram, pertahankan SEMUA kandidat yang fisiknya cocok sebagai 'possible' (jangan ditolak).`
              : ocrUncertain
                ? "PERINGATAN OCR: Kode model pada stiker belum terbaca pasti / berbeda antar-AI. Baca ulang digit stiker langsung dari foto dan cocokkan HANYA dengan kolom 'kode:' di daftar kandidat, atau andalkan ciri fisik kamera dan bodi!"
              : features.ocrText
                ? `Teks tercetak yang sempat terdeteksi pada foto (cek ulang langsung di gambar): "${features.ocrText}"`
                : "",
          features.cameraText ? `Teks dekat kamera: "${features.cameraText}"` : "",
          features.modifications ? `PERINGATAN MODIFIKASI: ${JSON.stringify(features.modifications)}` : "",
          ensembleDisagreements.length ? `Hal yang wajib dipastikan langsung dari foto: ${ensembleDisagreements.join(", ")}.` : "",
          stage2BrandGuide,
          stage2Memory,
          "Kandidat katalog lengkap dengan ciri pembeda fisik dan kode resmi (kode:):",
          shortlistText,
          "Kembalikan HANYA objek JSON valid tanpa markdown.",
        ]
          .filter(Boolean)
          .join("\n\n");

        const verification = await runStage2Verifier(
          c.env.AI,
          stage2Images,
          stage2System,
          stage2User,
          22_000,
          geminiKeys,
          undefined,
          aiGateway,
          { thinkingLevel: "medium" },
        );
        let parsedVer = parseVerificationOutput(verification.text, shortlistIds);

        // Adaptive Dual-Brain Stage-2 Consensus: consult a second distinct verifier when primary Stage-2
        // rejected all candidates, was uncertain (no strong_match), disagreed with Stage 1, or had OCR warnings.
        const primaryTopPositive = parsedVer.guesses
          .filter((g) => g.verdict !== "mismatch")
          .sort((a, b) => b.confidence - a.confidence)[0];
        const stage1TopId = [...freeMatchedMap.entries()].sort((a, b) => b[1].confidence - a[1].confidence)[0]?.[0];
        const stage2NeedsConsensus =
          parsedVer.rejectedAll ||
          !primaryTopPositive ||
          primaryTopPositive.verdict !== "strong_match" ||
          (Boolean(stage1TopId) && primaryTopPositive.id !== stage1TopId) ||
          ensembleDisagreements.length > 0 ||
          ocrRejectedWarnings.length > 0;
        if (stage2NeedsConsensus) {
          try {
            const verification2 = await runStage2Verifier(
              c.env.AI,
              stage2Images,
              stage2System,
              stage2User,
              12_000,
              geminiKeys,
              undefined,
              aiGateway,
              {
                excludeTags: new Set([verification.modelTag]),
                thinkingLevel: "low",
                maxTargets: 2,
              },
            );
            const parsedVer2 = parseVerificationOutput(verification2.text, shortlistIds);
            parsedVer = mergeStage2Verifications(parsedVer, parsedVer2);
            activeSkills.push("konsensus-verifier-2-ai");
          } catch {
            // Keep primary Stage-2 verification cleanly when secondary verifier is unavailable.
          }
        }
        features.verifierRan = true;
        features.verifierRejectedAll = parsedVer.rejectedAll;
        features.mismatchExplanation = parsedVer.mismatchExplanation;
        if (parsedVer.correctedFeatures.cameraCount !== undefined) {
          features.cameraCount = parsedVer.correctedFeatures.cameraCount;
        }
        if (parsedVer.correctedFeatures.cameraStyle) {
          features.cameraStyle = parsedVer.correctedFeatures.cameraStyle;
        }
        if (parsedVer.correctedFeatures.cameraShape) {
          features.cameraShape = parsedVer.correctedFeatures.cameraShape;
        }
        if (parsedVer.correctedFeatures.cameraLayout) {
          features.cameraLayout = parsedVer.correctedFeatures.cameraLayout;
        }
        if (parsedVer.correctedFeatures.cameraPosition) {
          features.cameraPosition = parsedVer.correctedFeatures.cameraPosition;
        }
        if (parsedVer.correctedFeatures.fingerprintPosition) {
          features.fingerprintPosition = parsedVer.correctedFeatures.fingerprintPosition;
        } else if (!parsedVer.rejectedAll && features.fingerprintPosition) {
          // If Stage 2 omitted fingerprintPosition while unanimously confirming strong_match models
          // whose rear-FP hardware contradicts Stage 1, clear the stale Stage-1 rear-FP hallucination.
          const strongMatches = parsedVer.guesses.filter((g) => g.verdict === "strong_match");
          const stage1RearFp = hasBackFingerprint(features.fingerprintPosition);
          if (strongMatches.length > 0 && stage1RearFp !== null) {
            const strongFpFlags = strongMatches
              .map((g) => modelById.get(g.id))
              .filter((m): m is ModelRow => Boolean(m))
              .map((m) =>
                hasBackFingerprint(
                  m.fingerprint_position ?? (m.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada"),
                ),
              );
            if (
              strongFpFlags.length > 0 &&
              strongFpFlags.every((flag) => flag !== null && flag !== stage1RearFp)
            ) {
              features.fingerprintPosition = strongFpFlags[0] ? "tengah_atas" : "tidak_ada";
            }
          }
        }
        if (parsedVer.correctedFeatures.frameEdge) {
          features.frameEdge = parsedVer.correctedFeatures.frameEdge;
        }
        if (parsedVer.correctedFeatures.backFinish) {
          features.backFinish = parsedVer.correctedFeatures.backFinish;
        }
        if (parsedVer.correctedFeatures.backColor) {
          features.backColor = parsedVer.correctedFeatures.backColor;
        }
        if (parsedVer.correctedFeatures.microDetails) {
          features.microDetails = parsedVer.correctedFeatures.microDetails;
        }
        features = sanitizeBackOnlyObservations(features, hasFramePortsInput);
        activeSkills.push("verifikasi-visual-2-tahap");
        if (parsedVer.verifierReasoning) {
          features.visualReasoning = parsedVer.verifierReasoning;
        }

        // Only trust Stage 2 correctedCode when Stage 1 actually observed a printed code/sticker on the photo,
        // preventing Stage 2 from copying a candidate's catalog kode: on plain sticker-free photos.
        if (hasObservedCodeInPhoto && parsedVer.correctedCode && !parsedVer.rejectedAll) {
          const recheck = await c.env.DB.prepare(
            "SELECT m.id,m.brand,m.model_name,c.code FROM phone_model_codes c JOIN phone_models m ON m.id=c.phone_model_id WHERE UPPER(c.code)=?1 LIMIT 1",
          )
            .bind(parsedVer.correctedCode)
            .first<{ id: string; brand: string; model_name: string; code: string }>();
          const recheckModel = recheck ? modelById.get(recheck.id) : undefined;
          if (
            recheck &&
            recheckModel &&
            (!effectiveBrand || brandMatches(recheckModel.brand, effectiveBrand)) &&
            isOcrCodePhysicallyCompatible(features, recheckModel, confusionsRes.results, correctionsRes.results).compatible
          ) {
            codeMatch = "exact";
            method = "code";
            features.detectedCode = recheck.code;
            matched = [
              {
                ...recheck,
                score: 0.97,
                reason: `Kode model ${recheck.code} terverifikasi ulang pada foto dan cocok fisik`,
              },
            ];
          }
        }

        if (!matched.length) {
          if (parsedVer.guesses.length > 0) {
            const mergedRanked = [...parsedVer.guesses];
            const verdictIds = new Set(parsedVer.guesses.map((g) => g.id));
            if (!parsedVer.rejectedAll) {
              for (const [modelId, freeGuess] of freeMatchedMap.entries()) {
                if (!verdictIds.has(modelId)) {
                  mergedRanked.push({
                    id: modelId,
                    confidence: Number(Math.min(0.62, freeGuess.confidence * 0.85).toFixed(3)),
                    verdict: "possible",
                    reason: freeGuess.reason,
                  });
                }
              }
            }
            features.rankedCandidates = mergedRanked;
          } else if (freeMatchedMap.size > 0) {
            features.rankedCandidates = [...freeMatchedMap.values()];
          }
        }
        aiModelTag = `${aiModelTag}+verified`;
      } catch (err) {
        if (isQuotaExhaustedError(err)) aiQuotaExhausted = true;
        // Fall back to stage-1 guesses and physics scoring if verification times out or hits daily quota.
        if (freeMatchedMap.size > 0) {
          features.rankedCandidates = [...freeMatchedMap.values()];
        }
      }
    }

    if (!matched.length) {
      const ranked = rankVisualCandidates(
        features,
        poolModels,
        modelById,
        codeByModel,
        confusionsRes.results,
        correctionsRes.results,
        brandHint,
      );
      topContradictions = ranked[0]?.contradictions ?? [];
      matched = ranked.map((item) => ({
        id: item.id,
        brand: item.brand,
        model_name: item.model_name,
        code: item.code,
        score: item.score,
        reason: item.reason,
      }));
    }

    // Stage 2.5: When top candidates are tight or uncertain and saved reference photos exist in D1,
    // compare camera module geometry and micro-details directly against saved reference photos (including twin siblings).
    if (
      codeMatch !== "exact" &&
      matched.length >= 2 &&
      !features.verifierRejectedAll &&
      (matched[0].score < 0.82 || matched[0].score - matched[1].score < 0.14)
    ) {
      const top4 = matched.slice(0, 4);
      const refRows = await c.env.DB.prepare(
        `SELECT id,phone_model_id,image_key FROM phone_model_photos WHERE phone_model_id IN (${top4.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY is_primary DESC, created_at DESC`,
      )
        .bind(...top4.map((item) => item.id))
        .all<{ id: string; phone_model_id: string; image_key: string }>();

      const chosenRefs: { modelId: string; label: string; imageKey: string }[] = [];
      for (const cand of top4) {
        if (chosenRefs.length >= 3) break;
        const hit = refRows.results.find((row) => row.phone_model_id === cand.id);
        if (hit) chosenRefs.push({ modelId: cand.id, label: `${cand.brand} ${cand.model_name} (id:${cand.id})`, imageKey: hit.image_key });
      }

      if (chosenRefs.length >= 1) {
        const refVisionInputs: VisionImageInput[] = [];
        for (const ref of chosenRefs) {
          try {
            const stored = await getPhoto(c.env, ref.imageKey);
            if (!stored) continue;
            const buf =
              stored.body instanceof Uint8Array
                ? stored.body
                : new Uint8Array(await new Response(stored.body).arrayBuffer());
            if (buf.byteLength === 0 || buf.byteLength > 1_200_000) continue;
            refVisionInputs.push({
              role: "reference_photo",
              dataUri: `data:${stored.contentType};base64,${bytesToBase64(buf)}`,
              label: ref.label,
            });
          } catch {
            // Skip unreadable reference blobs cleanly.
          }
        }

        if (refVisionInputs.length >= 2) {
          try {
            const refSystem = [
              "You are performing a forensic tie-breaker between a customer's smartphone back photo and labeled reference photos from the shop database.",
              "PRIORITY: Compare physical 3D camera island silhouette, lens count & positions, flash placement, and rear fingerprint pad FIRST (a same model can be in different colors or carry store stickers). When geometry is nearly identical, ALSO inspect fine micro-details (camera MP stamp, bezel trim, back texture/pattern, Key Island button frame, logo style/position).",
              "Return ONLY valid JSON: { bestId (exact candidate id or null), confidence (0.5-0.88), reason (1 concise Indonesian sentence referencing geometry and key micro-details) }.",
            ].join(" ");
            const refUser = `Bandingkan FOTO PELANGGAN dengan foto referensi berikut: ${chosenRefs.map((r) => r.label).join(" | ")}. Pilih bestId yang bentuk modul kamera dan punggungnya paling identik secara geometri dan detail mikro.`;
            const refVer = await runStage2Verifier(
              c.env.AI,
              [visionImages[0], ...refVisionInputs],
              refSystem,
              refUser,
              14_000,
              geminiKeys,
              undefined,
              aiGateway,
              { thinkingLevel: "low" },
            );
            const refParsed = parseJsonObject(refVer.text);
            const bestId = String(refParsed.bestId ?? refParsed.best_id ?? "").trim();
            const refConf = Number(refParsed.confidence ?? 0);
            const refReason = String(refParsed.reason ?? "").trim().slice(0, 160);
            const winnerIdx = matched.findIndex((item) => item.id === bestId);
            if (winnerIdx >= 0 && Number.isFinite(refConf) && refConf >= 0.72) {
              const winner = matched[winnerIdx];
              winner.score = Number(Math.min(0.88, Math.max(winner.score + 0.08, refConf)).toFixed(3));
              if (refReason) winner.reason = refReason;
              matched.sort((a, b) => b.score - a.score);
              activeSkills.push("perbandingan-foto-referensi");
            }
          } catch {
            // Keep Stage-2 ranking intact if reference tie-breaker fails or times out.
          }
        } else if (refVisionInputs.length === 1) {
          try {
            const singleRef = chosenRefs[0];
            const refSystem = [
              "You are comparing a customer's smartphone back photo against ONE saved reference photo from the shop database.",
              "Ignore body color differences and bench stickers; compare physical camera island silhouette, lens positions, flash/halo ring, rear fingerprint, and fine accents.",
              "Return ONLY valid JSON: { verdict ('same_model' | 'different_model' | 'uncertain'), confidence (0.5-0.88), reason (1 concise Indonesian sentence) }.",
            ].join(" ");
            const refUser = `Bandingkan FOTO PELANGGAN dengan foto referensi tersimpan untuk ${singleRef.label}. Apakah modul kamera dan fisik punggungnya sama persis?`;
            const refVer = await runStage2Verifier(
              c.env.AI,
              [visionImages[0], refVisionInputs[0]],
              refSystem,
              refUser,
              12_000,
              geminiKeys,
              undefined,
              aiGateway,
              { thinkingLevel: "low" },
            );
            const refParsed = parseJsonObject(refVer.text);
            const verdict = String(refParsed.verdict ?? "").trim().toLowerCase();
            const refConf = Number(refParsed.confidence ?? 0);
            const refReason = String(refParsed.reason ?? "").trim().slice(0, 160);
            const targetIdx = matched.findIndex((item) => item.id === singleRef.modelId);
            if (targetIdx >= 0 && Number.isFinite(refConf) && refConf >= 0.72) {
              const target = matched[targetIdx];
              if (verdict === "same_model") {
                target.score = Number(Math.min(0.86, target.score + 0.06).toFixed(3));
                if (refReason) target.reason = refReason;
                matched.sort((a, b) => b.score - a.score);
                activeSkills.push("perbandingan-foto-referensi");
              } else if (verdict === "different_model") {
                target.score = Number(Math.max(0.25, target.score - 0.10).toFixed(3));
                if (refReason) target.reason = `Beda dengan foto referensi: ${refReason}`.slice(0, 160);
                matched.sort((a, b) => b.score - a.score);
                activeSkills.push("perbandingan-foto-referensi");
              }
            }
          } catch {
            // Keep Stage-2 ranking intact if single-reference check fails or times out.
          }
        }
      }
    }

    if (matched.length > 0) {
      const candidateIds = matched.map((item) => item.id);
      const refPhotos = await c.env.DB.prepare(
        `SELECT id,phone_model_id,image_key,caption FROM phone_model_photos WHERE phone_model_id IN (${candidateIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY is_primary DESC, created_at DESC`,
      )
        .bind(...candidateIds)
        .all<{ id: string; phone_model_id: string; image_key: string; caption: string | null }>();
      const primaryRef = refPhotos.results.find((photo) => photo.phone_model_id === matched[0].id);
      if (primaryRef) matchedPhotoId = primaryRef.id;
    }
  }

  if (!matched.length && effectiveBrand && effectiveBrandModels.length > 0 && features.cameraVisible !== false) {
    matched = effectiveBrandModels.slice(0, 4).map((model, index) => ({
      id: model.id,
      brand: model.brand,
      model_name: model.model_name,
      code: codeByModel.get(model.id) ?? "",
      score: Number(Math.max(0.42, 0.58 - index * 0.04).toFixed(3)),
    }));
  }

  if (!aiAvailable && !matched.length) method = "manual";

  const refUrlByModel = new Map<string, string | null>();
  if (matched.length > 0) {
    const candidateIds = matched.map((item) => item.id);
    const refPhotos = await c.env.DB.prepare(
      `SELECT id,phone_model_id,image_key,caption FROM phone_model_photos WHERE phone_model_id IN (${candidateIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY is_primary DESC, created_at DESC`,
    )
      .bind(...candidateIds)
      .all<{ id: string; phone_model_id: string; image_key: string; caption: string | null }>();
    const primaryRef = refPhotos.results.find((photo) => photo.phone_model_id === matched[0].id);
    if (primaryRef) matchedPhotoId = primaryRef.id;
    for (const photo of refPhotos.results) {
      if (refUrlByModel.has(photo.phone_model_id)) continue;
      refUrlByModel.set(photo.phone_model_id, await signedFileUrl(photo.image_key, c.env.JWT_SECRET));
    }
  }

  const candidates: CandidateOut[] = matched.map((item) => ({
    id: item.id,
    brand: item.brand,
    modelName: item.model_name,
    code: item.code,
    score: item.score,
    ...(item.reason ? { reason: item.reason } : {}),
    ...(refUrlByModel.get(item.id) ? { referencePhotoUrl: refUrlByModel.get(item.id) } : {}),
  }));
  const best = matched[0];
  const confidence = best?.score ?? 0;
  const hasFramePortsPhoto = extraVisionImages.some((img) => img.role === "frame_ports");

  if (codeMatch === "exact" && best) {
    const exactMatchedModel = modelById.get(best.id);
    if (exactMatchedModel) {
      features = reconcileExactCodeFeatures(
        features,
        exactMatchedModel,
        features.detectedCode ?? (best.code || null),
        hasFramePortsPhoto,
        strictNameHints[0]?.text ?? null,
      );
    }
  }

  let frequentPair: { a: ModelRow; b: ModelRow } | null = null;
  if (candidates.length >= 2) {
    const firstId = candidates[0].id;
    const secondId = candidates[1].id;
    const pairHit = confusionsRes.results.find(
      (row) =>
        row.wrong_count >= 2 &&
        ((row.wrong_model_id === firstId && row.correct_model_id === secondId) ||
          (row.wrong_model_id === secondId && row.correct_model_id === firstId)),
    );
    const modelA = modelById.get(firstId);
    const modelB = modelById.get(secondId);
    if (pairHit && modelA && modelB) frequentPair = { a: modelA, b: modelB };
  }

  const candidateModels = candidates
    .map((candidate) => modelById.get(candidate.id))
    .filter((model): model is ModelRow => Boolean(model));
  const shouldAsk =
    codeMatch !== "exact" &&
    candidates.length > 1 &&
    (Boolean(frequentPair) || confidence < 0.85 || confidence - (candidates[1]?.score ?? 0) < 0.14);
  const asked = shouldAsk ? makeQuestions(candidateModels, frequentPair) : [];

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO scan_logs (id,image_key,photo_hash,raw_photo_hash,detected_code,code_match,camera_features,match_method,layout_score,predicted_model_id,matched_photo_id,confidence,candidates,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)",
    ).bind(
      scanId,
      imageKey,
      photoHash,
      rawPhotoHash,
      features.detectedCode,
      codeMatch,
      JSON.stringify(features),
      method,
      confidence,
      best?.id ?? null,
      matchedPhotoId,
      confidence,
      JSON.stringify(candidates),
      user.id,
      timestamp,
    ),
  ];
  for (const question of asked) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO scan_clarifications (id,scan_log_id,question_key,question_text,options,candidates_before,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)",
      ).bind(
        question.id,
        scanId,
        question.key,
        question.text,
        JSON.stringify(question.options),
        JSON.stringify(question.modelValues),
        timestamp,
      ),
    );
  }
  await c.env.DB.batch(statements);

  const certainty = determineScanCertainty(codeMatch, candidates, features, modelById);
  const compatibleSpareparts = best ? await listCompatibleSpareparts(c.env.DB, best.id, shopId) : [];
  const baseReason =
    features.visualReasoning ||
    (codeMatch === "exact"
      ? `Cocok persis dari ${features.detectedCode ? `kode model ${features.detectedCode}` : `tulisan ${strictNameHints[0]?.text ?? ""}`}.`
      : codeMatch === "partial"
        ? `Cocok sebagian dari ${features.detectedCode ? `kode ${features.detectedCode}` : `petunjuk ${strictNameHints[0]?.text ?? ""}`}.`
        : !aiAvailable && aiQuotaExhausted
          ? "Kuota AI harian sementara habis. Gunakan pencarian kode model atau pilih tipe HP manual."
          : !aiAvailable && effectiveBrand && best
            ? `Kandidat ${effectiveBrand} dari daftar tipe HP. Jawab pertanyaan ciri fisik di bawah atau pilih tipe yang sesuai.`
            : !aiAvailable
              ? "Deteksi foto sedang tidak aktif. Pilih tipe HP dari daftar atau ketik kode model."
              : best
                ? effectiveBrand
                  ? `Dikenali dalam lini ${effectiveBrand} dari ciri fisik kamera, port/bingkai, dan sidik jari.`
                  : "Dikenali dari kemiripan ciri fisik punggung (kamera, port/bingkai, sidik jari)."
                : "Belum dapat menentukan tipe HP, pilih dari daftar atau ketik kode model.");
  const reason =
    certainty.status === "uncertain" && certainty.uncertainReason
      ? `${baseReason} ${certainty.uncertainReason}`
      : topContradictions.length > 0
        ? `${baseReason} Catatan: belum ada kecocokan penuh (${topContradictions.slice(0, 2).join(", ")}). Periksa kandidat lain atau koreksi tipe HP.`
        : baseReason;

  return c.json(
    {
      data: {
        scanLogId: scanId,
        imageKey,
        imageUrl: await signedFileUrl(imageKey, c.env.JWT_SECRET),
        brandHint: effectiveBrand,
        aiModel: aiModelTag,
        aiUsed: aiAvailable,
        aiQuotaExhausted,
        activeSkills,
        photoCount: visionImages.length,
        certainty: certainty.status,
        uncertainReason: certainty.uncertainReason,
        twinModels: certainty.twinModels,
        modifications: features.modifications ?? null,
        detectedCode: features.detectedCode,
        ocrText: features.ocrText,
        visualReasoning: features.visualReasoning,
        codeMatch,
        unregisteredCode: Boolean(features.detectedCode) && codeMatch === "none",
        features,
        matchMethod: method,
        confidence,
        reason,
        candidates,
        questions: asked.map((q) => ({ id: q.id, key: q.key, text: q.text, options: q.options })),
        compatibleSpareparts,
        manualRequired: !best || Boolean(features.verifierRejectedAll) || (!aiAvailable && codeMatch === "none"),
      },
    },
    201,
  );
});

scanRoutes.post("/scans/:id/confirm", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, confirmSchema);
  const scanId = c.req.param("id");
  const scan = await c.env.DB.prepare("SELECT id,candidates,image_key,raw_photo_hash FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, c.get("user").id)
    .first<{ id: string; candidates: string | null; image_key: string; raw_photo_hash: string | null }>();
  if (!scan) fail(404, "NOT_FOUND", "Riwayat pindai tidak ditemukan.");
  const [model, primaryCode] = await Promise.all([
    c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
      .bind(input.modelId)
      .first<{ id: string; brand: string; model_name: string }>(),
    c.env.DB.prepare("SELECT MIN(code) AS code FROM phone_model_codes WHERE phone_model_id=?1")
      .bind(input.modelId)
      .first<{ code: string | null }>(),
  ]);
  if (!model) fail(404, "MODEL_NOT_FOUND", "Tipe HP tidak ditemukan.");
  const prevCandidates = JSON.parse(scan.candidates ?? "[]") as CandidateOut[];
  const updatedCandidates: CandidateOut[] = [
    {
      id: model.id,
      brand: model.brand,
      modelName: model.model_name,
      code: primaryCode?.code ?? "",
      score: 1,
      reason: "Dikonfirmasi oleh teknisi",
    },
    ...prevCandidates.filter((item) => item.id !== model.id).slice(0, 3),
  ];
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE scan_logs SET confirmed_model_id=?1,candidates=?2,confidence=1 WHERE id=?3").bind(
      model.id,
      JSON.stringify(updatedCandidates),
      scanId,
    ),
    c.env.DB.prepare("UPDATE scan_clarifications SET decided=1 WHERE scan_log_id=?1 AND answer IS NULL").bind(scanId),
  ]);
  const photoRes = await saveSharedModelPhoto(c.env.DB, {
    modelId: model.id,
    imageKey: scan.image_key,
    photoHash: scan.raw_photo_hash,
    caption: "Dikonfirmasi dari hasil pindai",
    source: "scan",
  });
  const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, model.id, shopIdOf(c.get("user")));
  const message = photoRes.limitReached
    ? `Terkonfirmasi benar. Kuota foto belakang untuk model ini sudah penuh (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`
    : photoRes.deduplicated
      ? `Terkonfirmasi benar. Foto yang sama sudah tersimpan di database AI bersama (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`
      : `Terkonfirmasi benar. Foto otomatis disimpan ke database AI bersama (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`;
  return c.json({
    data: {
      scanLogId: scanId,
      confirmedModelId: model.id,
      brand: model.brand,
      modelName: model.model_name,
      photoSaved: photoRes.saved,
      photoDeduplicated: photoRes.deduplicated,
      photoLimitReached: photoRes.limitReached,
      photoCount: photoRes.photoCount,
      maxPhotosPerModel: photoRes.maxPhotosPerModel,
      message,
      compatibleSpareparts,
    },
  });
});

scanRoutes.get("/scans/history", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT s.id,s.image_key,s.detected_code,s.code_match,s.camera_features,s.match_method,s.confidence,s.candidates,s.predicted_model_id,s.confirmed_model_id,s.is_corrected,s.created_at,m.id AS model_id,m.brand,m.model_name,m.release_year,m.camera_count,m.camera_layout,m.camera_shape,m.camera_position,m.camera_module_width_ratio,m.flash_position,m.has_back_fingerprint_sensor,m.fingerprint_position,m.correction_count FROM scan_logs s LEFT JOIN phone_models m ON m.id=COALESCE(s.confirmed_model_id, s.predicted_model_id) WHERE s.user_id=?1 ORDER BY s.created_at DESC LIMIT 100",
  )
    .bind(c.get("user").id)
    .all<Record<string, unknown>>();

  const scanIds = rows.results.map((row) => String(row.id));
  const clarificationsByScan = new Map<string, Record<string, unknown>[]>();
  for (let offset = 0; offset < scanIds.length; offset += 80) {
    const chunk = scanIds.slice(offset, offset + 80);
    const clarificationRows = await c.env.DB.prepare(
      `SELECT id,scan_log_id,question_key,question_text,options,answer,decided,created_at FROM scan_clarifications WHERE scan_log_id IN (${chunk.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY created_at`,
    )
      .bind(...chunk)
      .all<Record<string, unknown>>();
    for (const item of clarificationRows.results) {
      const key = String(item.scan_log_id);
      const list = clarificationsByScan.get(key) ?? [];
      list.push({
        ...item,
        options: typeof item.options === "string" ? JSON.parse(item.options) : [],
      });
      clarificationsByScan.set(key, list);
    }
  }

  const data = await Promise.all(
    rows.results.map(async (row) => {
      let cameraFeatures =
        typeof row.camera_features === "string" ? (JSON.parse(row.camera_features) as Features) : null;
      if (cameraFeatures && row.code_match === "exact" && row.model_id && row.brand && row.model_name) {
        const matchedModel: ModelRow = {
          id: String(row.model_id),
          brand: String(row.brand),
          model_name: String(row.model_name),
          release_year: row.release_year ? Number(row.release_year) : null,
          camera_count: Number(row.camera_count ?? 0),
          camera_layout: row.camera_layout ? String(row.camera_layout) : null,
          camera_shape: row.camera_shape ? String(row.camera_shape) : null,
          camera_position: row.camera_position ? String(row.camera_position) : null,
          camera_module_width_ratio:
            row.camera_module_width_ratio !== null && row.camera_module_width_ratio !== undefined
              ? Number(row.camera_module_width_ratio)
              : null,
          flash_position: row.flash_position ? String(row.flash_position) : null,
          has_back_fingerprint_sensor: Number(row.has_back_fingerprint_sensor ?? 0),
          fingerprint_position: row.fingerprint_position ? String(row.fingerprint_position) : null,
          correction_count: Number(row.correction_count ?? 0),
        };
        cameraFeatures = reconcileExactCodeFeatures(
          cameraFeatures,
          matchedModel,
          row.detected_code ? String(row.detected_code) : null,
          false,
        );
      }
      return {
        ...row,
        imageUrl: await signedFileUrl(String(row.image_key), c.env.JWT_SECRET),
        cameraFeatures,
        candidates: typeof row.candidates === "string" ? JSON.parse(row.candidates) : [],
        clarifications: clarificationsByScan.get(String(row.id)) ?? [],
      };
    }),
  );
  return c.json({ data });
});

scanRoutes.get("/scans/learning-summary", async (c) => {
  const [corrections, confusions, byModel, counts, confirmCounts, scanStats, photoStats, allModelsRes] = await Promise.all([
    c.env.DB.prepare(
      "SELECT sc.id,sc.detected_code,sc.correct_code,sc.created_at,w.brand AS wrong_brand,w.model_name AS wrong_model,r.id AS correct_model_id,r.brand AS correct_brand,r.model_name AS correct_model FROM scan_corrections sc LEFT JOIN phone_models w ON w.id=sc.wrong_model_id JOIN phone_models r ON r.id=sc.correct_model_id ORDER BY sc.created_at DESC LIMIT 30",
    ).all(),
    c.env.DB.prepare(
      "SELECT mc.wrong_count,mc.updated_at,w.id AS wrong_model_id,w.brand AS wrong_brand,w.model_name AS wrong_model,c.id AS correct_model_id,c.brand AS correct_brand,c.model_name AS correct_model FROM model_confusions mc JOIN phone_models w ON w.id=mc.wrong_model_id JOIN phone_models c ON c.id=mc.correct_model_id ORDER BY mc.wrong_count DESC LIMIT 20",
    ).all<Record<string, unknown>>(),
    c.env.DB.prepare(
      "SELECT m.id,m.brand,m.model_name,m.correction_count,(SELECT COUNT(*) FROM phone_model_photos p WHERE p.phone_model_id=m.id) AS photo_count FROM phone_models m WHERE m.correction_count>0 ORDER BY m.correction_count DESC, photo_count ASC LIMIT 20",
    ).all(),
    c.env.DB.prepare("SELECT COUNT(*) AS corrections FROM scan_corrections").first<{ corrections: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS confirmations FROM catalog_attribute_confirmations").first<{ confirmations: number }>(),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS total_scans, SUM(CASE WHEN confirmed_model_id IS NOT NULL THEN 1 ELSE 0 END) AS confirmed_scans, SUM(CASE WHEN confirmed_model_id IS NOT NULL AND is_corrected=0 THEN 1 ELSE 0 END) AS exact_hits FROM scan_logs",
    ).first<{ total_scans: number; confirmed_scans: number | null; exact_hits: number | null }>(),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS total_photos, COUNT(DISTINCT phone_model_id) AS models_with_photos FROM phone_model_photos",
    ).first<{ total_photos: number; models_with_photos: number }>(),
    c.env.DB.prepare("SELECT * FROM phone_models LIMIT 1000").all<ModelRow>(),
  ]);

  const modelMap = new Map(allModelsRes.results.map((m) => [m.id, m]));
  const enrichedConfusions = confusions.results.map((row) => {
    const wrongModel = modelMap.get(String(row.wrong_model_id));
    const correctModel = modelMap.get(String(row.correct_model_id));
    return {
      ...row,
      distinguishers: wrongModel && correctModel ? compareModelsDistinguishers(wrongModel, correctModel) : [],
    };
  });

  const confirmedCount = Number(scanStats?.confirmed_scans ?? 0);
  const exactHits = Number(scanStats?.exact_hits ?? 0);
  const accuracyRate = confirmedCount > 0 ? Math.round((exactHits / confirmedCount) * 100) : null;

  return c.json({
    data: {
      totalScans: Number(scanStats?.total_scans ?? 0),
      confirmedCount,
      accuracyRate,
      correctionCount: counts?.corrections ?? 0,
      confirmedAttributesCount: confirmCounts?.confirmations ?? 0,
      totalReferencePhotos: Number(photoStats?.total_photos ?? 0),
      modelsWithPhotos: Number(photoStats?.models_with_photos ?? 0),
      maxPhotosPerModel: MAX_PHOTOS_PER_MODEL,
      recentCorrections: corrections.results,
      frequentConfusions: enrichedConfusions,
      correctionsByModel: byModel.results,
    },
  });
});

scanRoutes.post("/scans/:id/clarifications/:clarificationId", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, clarificationSchema);
  const scanId = c.req.param("id");
  const clarificationId = c.req.param("clarificationId");
  const scan = await c.env.DB.prepare("SELECT id,candidates,image_key,raw_photo_hash FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, c.get("user").id)
    .first<{ id: string; candidates: string | null; image_key: string; raw_photo_hash: string | null }>();
  const question = await c.env.DB.prepare("SELECT * FROM scan_clarifications WHERE id=?1 AND scan_log_id=?2")
    .bind(clarificationId, scanId)
    .first<{ id: string; question_key: string; options: string; candidates_before: string | null }>();
  if (!scan || !question) fail(404, "NOT_FOUND", "Pertanyaan pindai tidak ditemukan.");
  const options = JSON.parse(question.options) as string[];
  if (input.answer !== null && !options.includes(input.answer)) {
    fail(422, "INVALID_ANSWER", "Pilih salah satu jawaban yang tersedia.");
  }
  const before = JSON.parse(question.candidates_before ?? "{}") as Record<string, string>;
  const remaining =
    input.answer === null
      ? Object.keys(before)
      : Object.entries(before)
          .filter(([, value]) => value === input.answer)
          .map(([modelId]) => modelId);

  const decidedModelId = remaining.length === 1 ? remaining[0] : null;
  const timestamp = now();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare("UPDATE scan_clarifications SET answer=?1,candidates_after=?2,decided=?3 WHERE id=?4").bind(
      input.answer,
      JSON.stringify(remaining),
      decidedModelId ? 1 : 0,
      clarificationId,
    ),
  ];
  if (decidedModelId) {
    statements.push(c.env.DB.prepare("UPDATE scan_logs SET confirmed_model_id=?1 WHERE id=?2").bind(decidedModelId, scanId));
  }
  if (decidedModelId && input.answer !== null && question.question_key !== "direct_model_choice") {
    statements.push(
      c.env.DB.prepare(
        "UPDATE catalog_attribute_confirmations SET disputed_count=disputed_count+1 WHERE phone_model_id=?1 AND attribute_key=?2 AND value!=?3",
      ).bind(decidedModelId, question.question_key, input.answer),
    );
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO catalog_attribute_confirmations (id,phone_model_id,attribute_key,value,confirmed_count,disputed_count,last_confirmed_at,created_at) VALUES (?1,?2,?3,?4,1,0,?5,?5) ON CONFLICT(phone_model_id,attribute_key,value) DO UPDATE SET confirmed_count=confirmed_count+1,last_confirmed_at=excluded.last_confirmed_at",
      ).bind(id(), decidedModelId, question.question_key, input.answer, timestamp),
    );
  }
  await c.env.DB.batch(statements);
  if (decidedModelId) {
    await saveSharedModelPhoto(c.env.DB, {
      modelId: decidedModelId,
      imageKey: scan.image_key,
      photoHash: scan.raw_photo_hash,
      caption: "Dipastikan lewat pertanyaan ciri fisik",
      source: "scan",
    });
  }

  const candidates = JSON.parse(scan.candidates ?? "[]") as CandidateOut[];
  const filteredCandidates =
    input.answer === null ? candidates : candidates.filter((candidate) => remaining.includes(candidate.id));
  const targetModelId = decidedModelId ?? filteredCandidates[0]?.id ?? null;
  const compatibleSpareparts = targetModelId ? await listCompatibleSpareparts(c.env.DB, targetModelId, shopIdOf(c.get("user"))) : [];

  return c.json({
    data: {
      candidates: filteredCandidates,
      decidedModelId,
      compatibleSpareparts,
    },
  });
});

scanRoutes.post("/scans/:id/correction", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, correctionSchema);
  const user = c.get("user");
  const shopId = shopIdOf(user);
  const scanId = c.req.param("id");
  const timestamp = now();
  const scan = await c.env.DB.prepare("SELECT * FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, user.id)
    .first<Record<string, unknown>>();
  if (!scan) fail(404, "NOT_FOUND", "Riwayat pindai tidak ditemukan.");
  const [correct, primaryCode] = await Promise.all([
    c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
      .bind(input.correctModelId)
      .first<{ id: string; brand: string; model_name: string }>(),
    c.env.DB.prepare("SELECT MIN(code) AS code FROM phone_model_codes WHERE phone_model_id=?1")
      .bind(input.correctModelId)
      .first<{ code: string | null }>(),
  ]);
  if (!correct) fail(404, "MODEL_NOT_FOUND", "Tipe HP tujuan koreksi tidak ditemukan.");

  const wrongId = String(scan.predicted_model_id ?? "") || null;
  const detectedCode = normalizeCode(scan.detected_code);
  const codeToLearn = normalizeCode(input.correctCode) ?? detectedCode;
  const prevCandidates = JSON.parse(String(scan.candidates ?? "[]")) as CandidateOut[];
  const updatedCandidates: CandidateOut[] = [
    {
      id: correct.id,
      brand: correct.brand,
      modelName: correct.model_name,
      code: codeToLearn ?? primaryCode?.code ?? "",
      score: 1,
      reason: "Dikoreksi oleh teknisi",
    },
    ...prevCandidates.filter((item) => item.id !== correct.id).slice(0, 3),
  ];

  const previousConfirmedId = String(scan.confirmed_model_id ?? "") || null;
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO scan_corrections (id,scan_log_id,wrong_model_id,correct_model_id,detected_code,correct_code,camera_features,photo_hash,raw_photo_hash,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
    ).bind(
      id(),
      scanId,
      wrongId,
      input.correctModelId,
      detectedCode,
      codeToLearn,
      scan.camera_features ?? null,
      scan.photo_hash ?? null,
      scan.raw_photo_hash ?? null,
      user.id,
      timestamp,
    ),
    c.env.DB.prepare(
      "UPDATE scan_logs SET confirmed_model_id=?1,is_corrected=1,candidates=?2,confidence=1 WHERE id=?3",
    ).bind(input.correctModelId, JSON.stringify(updatedCandidates), scanId),
    c.env.DB.prepare("UPDATE scan_clarifications SET decided=1 WHERE scan_log_id=?1 AND answer IS NULL").bind(scanId),
    c.env.DB.prepare("UPDATE phone_models SET correction_count=correction_count+1,updated_at=?1 WHERE id=?2").bind(
      timestamp,
      input.correctModelId,
    ),
  ];
  if (previousConfirmedId && previousConfirmedId !== input.correctModelId) {
    statements.push(
      c.env.DB.prepare(
        "DELETE FROM phone_model_photos WHERE phone_model_id=?1 AND image_key=?2",
      ).bind(previousConfirmedId, scan.image_key),
    );
  }
  if (wrongId && wrongId !== input.correctModelId) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO model_confusions (id,wrong_model_id,correct_model_id,wrong_count,last_detected_code,last_camera_features,updated_at) VALUES (?1,?2,?3,1,?4,?5,?6) ON CONFLICT(wrong_model_id,correct_model_id) DO UPDATE SET wrong_count=wrong_count+1,last_detected_code=excluded.last_detected_code,last_camera_features=excluded.last_camera_features,updated_at=excluded.updated_at",
      ).bind(id(), wrongId, input.correctModelId, detectedCode, scan.camera_features ?? null, timestamp),
    );
  }
  if (codeToLearn) {
    statements.push(
      c.env.DB.prepare(
        "INSERT INTO phone_model_codes (id,phone_model_id,code,source,created_at) VALUES (?1,?2,?3,'correction',?4) ON CONFLICT(code) DO UPDATE SET phone_model_id=excluded.phone_model_id,source='correction' WHERE phone_model_codes.source!='seed'",
      ).bind(id(), input.correctModelId, codeToLearn, timestamp),
    );
  }
  await c.env.DB.batch(statements);
  const photoRes = await saveSharedModelPhoto(c.env.DB, {
    modelId: input.correctModelId,
    imageKey: String(scan.image_key),
    photoHash: scan.raw_photo_hash ? String(scan.raw_photo_hash) : null,
    caption: "Dikoreksi dari hasil pindai",
    source: "correction",
  });
  const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, input.correctModelId, shopId);
  const message = photoRes.limitReached
    ? `Koreksi tersimpan ke database AI bersama. Kuota foto belakang untuk model ini sudah penuh (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`
    : photoRes.deduplicated
      ? `Koreksi tersimpan ke database AI bersama. Foto yang sama sudah ada (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`
      : `Koreksi tersimpan. Foto otomatis ditambahkan ke database AI bersama (${photoRes.photoCount}/${photoRes.maxPhotosPerModel} foto).`;
  return c.json({
    data: {
      scanLogId: scanId,
      correctModelId: input.correctModelId,
      brand: correct.brand,
      modelName: correct.model_name,
      learned: true,
      photoSaved: photoRes.saved,
      photoDeduplicated: photoRes.deduplicated,
      photoLimitReached: photoRes.limitReached,
      photoCount: photoRes.photoCount,
      maxPhotosPerModel: photoRes.maxPhotosPerModel,
      message,
      compatibleSpareparts,
    },
  });
});
