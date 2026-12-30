import { Hono } from "hono";
import { z } from "zod";
import { getBrandFieldGuide } from "../lib/ai-skills/brand-field-guide";
import { extractCodesFromText } from "../lib/ai-skills/ocr-camera-text-skill";
import { buildShopMemoryBriefing } from "../lib/ai-skills/shop-memory-skill";
import {
  normalizeVerdict,
  parseJsonObject,
  runDualBrainStage1,
  runStage2Verifier,
  type VisionImageInput,
} from "../lib/ai-skills/vision-ensemble-skill";
import { requireAuth, requireTrustedOrigin } from "../lib/auth";
import { base64ToBytes, bytesToBase64, sha256 } from "../lib/crypto";
import { fail, id, now, parseJson, signedFileUrl } from "../lib/http";
import {
  audioJackLabel,
  compareModelsDistinguishers,
  deriveHardwareProfile,
  determineScanCertainty,
  evaluateModelPhysics,
  normalizeCode,
  portLabel,
  rankVisualCandidates,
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

function modelNameScore(model: ModelRow, hint: string): number {
  const q = hint.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!q) return 0;
  const full = `${model.brand} ${model.model_name}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nameOnly = model.model_name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (full === q || nameOnly === q) return 0.96;
  if (full.includes(q) || nameOnly.includes(q)) return 0.92;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2 && !brandMatches(model.brand, t));
  if (!tokens.length) return 0;
  const hitCount = tokens.filter((t) => full.includes(t)).length;
  if (hitCount === tokens.length) return 0.89;
  if (hitCount > 0) return Number((0.68 + (hitCount / tokens.length) * 0.16).toFixed(3));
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
  for (const item of rejectedRaw.slice(0, 10)) {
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

  const mismatchRaw = String(parsed.mismatchExplanation ?? parsed.mismatch_explanation ?? "").trim();
  const reasoningRaw = String(parsed.visualSummary ?? parsed.visual_summary ?? parsed.reasoning ?? "").trim();
  const hasAnyPositive = guesses.some((g) => g.verdict !== "mismatch");
  const rejectedAll = Boolean(parsed.noneMatch ?? parsed.none_match) || (!hasAnyPositive && guesses.length > 0);

  return {
    guesses,
    rejectedAll,
    mismatchExplanation: mismatchRaw ? mismatchRaw.slice(0, 220) : null,
    verifierReasoning: reasoningRaw ? reasoningRaw.slice(0, 240) : null,
  };
}

const questionDefinitions: Record<
  string,
  { title: string; valueOf: (model: ModelRow) => string | null }
> = {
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
  if (exact) {
    const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, exact.id);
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
  const compatibleSpareparts = candidates[0] ? await listCompatibleSpareparts(c.env.DB, candidates[0].id) : [];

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
    mimeType = input.mimeType && /^image\/(jpeg|png|webp)$/i.test(input.mimeType) ? input.mimeType : "image/jpeg";
    try {
      bytes = base64ToBytes(input.imageBase64);
    } catch {
      fail(422, "INVALID_IMAGE", "Data foto tidak valid. Ambil foto ulang lalu coba lagi.");
    }
    if (bytes.byteLength === 0) fail(422, "FILE_REQUIRED", "Pilih foto bagian belakang HP.");
    if (bytes.byteLength > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 8 MB.");
    brandHint = normalizeBrandHint(input.brandHint);
    modelHint = input.modelHint?.trim().slice(0, 80) || null;
    for (const extra of input.extraImages ?? []) {
      const extraMime = extra.mimeType && /^image\/(jpeg|png|webp)$/i.test(extra.mimeType) ? extra.mimeType : "image/jpeg";
      let extraBytes: Uint8Array;
      try {
        extraBytes = base64ToBytes(extra.imageBase64);
      } catch {
        fail(422, "INVALID_IMAGE", "Data foto tambahan tidak valid.");
      }
      if (extraBytes.byteLength === 0 || extraBytes.byteLength > 8 * 1024 * 1024) {
        fail(413, "FILE_TOO_LARGE", "Ukuran foto tambahan maksimal 8 MB.");
      }
      extraHashSalt += `|${extra.role}:${extraBytes.byteLength}:${extraBytes[0] ?? 0}:${extraBytes[extraBytes.byteLength - 1] ?? 0}`;
      extraVisionImages.push({
        role: extra.role,
        dataUri: `data:${extraMime};base64,${bytesToBase64(extraBytes)}`,
      });
    }
  } else {
    const form = await c.req.raw.formData();
    const file = form.get("file");
    if (!(file instanceof File)) fail(422, "FILE_REQUIRED", "Pilih foto bagian belakang HP.");
    if (file.size > 8 * 1024 * 1024) fail(413, "FILE_TOO_LARGE", "Ukuran foto maksimal 8 MB.");
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) fail(415, "UNSUPPORTED_IMAGE", "Gunakan foto JPG, PNG, atau WebP.");
    mimeType = file.type;
    bytes = new Uint8Array(await file.arrayBuffer());
    brandHint = normalizeBrandHint(form.get("brandHint"));
    const rawModelHint = String(form.get("modelHint") ?? "").trim();
    modelHint = rawModelHint ? rawModelHint.slice(0, 80) : null;
  }

  const user = c.get("user");
  const rawPhotoHash = await sha256(bytes);
  const hintBytes = new TextEncoder().encode(`|v6|${brandHint ?? ""}|${modelHint ?? ""}${extraHashSalt}`);
  const combined = new Uint8Array(bytes.byteLength + hintBytes.byteLength);
  combined.set(bytes, 0);
  combined.set(hintBytes, bytes.byteLength);
  const photoHash = await sha256(combined);

  // Match previously corrected or confirmed scans by raw image bytes first so identical photos honor saved corrections.
  const confirmedMatch = await c.env.DB.prepare(
    "SELECT id,user_id,image_key,candidates,confidence,detected_code,code_match,camera_features,match_method,predicted_model_id,confirmed_model_id,is_corrected,raw_photo_hash FROM scan_logs WHERE confirmed_model_id IS NOT NULL AND (raw_photo_hash=?1 OR photo_hash=?2) ORDER BY (user_id=?3) DESC, is_corrected DESC, created_at DESC LIMIT 1",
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
      listCompatibleSpareparts(c.env.DB, confirmedId),
    ]);
    if (confirmedModel) {
      if (!confirmedMatch.raw_photo_hash) {
        await c.env.DB.prepare("UPDATE scan_logs SET raw_photo_hash=?1 WHERE id=?2")
          .bind(rawPhotoHash, confirmedMatch.id)
          .run();
      }
      const isCorrected = Number(confirmedMatch.is_corrected ?? 0) === 1;
      const reason = isCorrected
        ? "Cocok dengan foto yang sebelumnya sudah dikoreksi dan tersimpan di database."
        : "Cocok dengan foto yang sebelumnya sudah dikonfirmasi di database.";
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
      if (String(confirmedMatch.user_id) !== user.id) {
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
      topModelId ? listCompatibleSpareparts(c.env.DB, topModelId) : Promise.resolve([]),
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

  const scanId = id();
  const imageKey = `scan_${user.id}_${scanId}.${extensionFor(mimeType)}`;
  const timestamp = now();

  const [modelsRes, codeRowsRes, confusionsRes, correctionsRes] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM phone_models ORDER BY is_popular_id DESC,brand,model_name LIMIT 600").all<ModelRow>(),
    c.env.DB.prepare("SELECT phone_model_id, MIN(code) AS primary_code FROM phone_model_codes GROUP BY phone_model_id").all<{
      phone_model_id: string;
      primary_code: string;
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
    c.env.PHOTOS.put(imageKey, bytes, {
      httpMetadata: { contentType: mimeType },
      customMetadata: { userId: user.id, scanId, ...(brandHint ? { brandHint } : {}) },
    }),
  ]);

  const allModels = modelsRes.results;
  const modelById = new Map(allModels.map((model) => [model.id, model]));
  const codeByModel = new Map(codeRowsRes.results.map((row) => [row.phone_model_id, row.primary_code]));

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
    backDesign: null,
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
  let aiModelTag = "offline-d1";
  let ensembleDisagreements: string[] = [];
  const activeSkills: string[] = ["hierarki-bukti", "panduan-fisik-merek", "ocr-stiker-kamera"];
  if (extraVisionImages.length > 0) activeSkills.push("multi-foto-detail");
  const dataUri = `data:${mimeType};base64,${bytesToBase64(bytes)}`;
  const visionImages: VisionImageInput[] = [{ role: "full_back", dataUri }, ...extraVisionImages];

  const brandGuide = getBrandFieldGuide(brandHint);
  const shopMemory = buildShopMemoryBriefing(confusionsRes.results, modelById, brandHint);
  if (shopMemory) activeSkills.push("memori-koreksi-toko");

  try {
    const stage1System = [
      "You are a master Indonesian smartphone repair technician performing forensic hardware identification from 1 to 3 photos.",
      "FOLLOW THIS STRICT EVIDENCE HIERARCHY (strongest first; NEVER be fooled by phone color or protective cases!):",
      "1) [STRONGEST] TEXT & MODEL CODE: Read EVERY legible character on back Postel/KOMINFO stickers ('Tipe:', 'Model:', 'CPHxxxx', 'SM-xxxx', 'RMXxxxx', 'Vxxxx', '22/23/24xxxxxx', 'Mxxxx', 'Xxxx'), tiny regulatory text at the bottom back, and text near camera lenses ('50MP', '48MP', 'AI TRIPLE CAMERA', 'QUAD CAMERA'). Put all regulatory/sticker text in ocrText, camera text in cameraText, exact code in detectedCode (null if unreadable), exact model name in detectedModelName (null if unreadable). Remember: a brand LOGO only proves brand, NEVER model!",
      "2) [SECOND] CAMERA MODULE: Set cameraVisible (true/false). Count ONLY real dark optical camera lenses (NOT LED flash or dummy rings) -> cameraCount. Identify cameraStyle ('two_big_rings', 'slim_pill_horizontal', 'slim_pill_vertical', 'frameless_rings', 'square_island', 'rectangular_island', 'center_circle', 'wide_visor'), cameraShape ('pil', 'kotak', 'persegi_panjang', 'bulat'), cameraLayout ('1-tunggal', '2-vertikal', '2-horizontal', '2-diagonal', '3-vertikal', '3-segitiga', '3-kotak', '4-kotak', '4-vertikal', '4-l'), lensSizePattern ('tunggal', 'semua_sama', '1_besar_lainnya_kecil', '2_ring_besar', '3_ring_besar_segitiga'), cameraPosition ('kiri_atas', 'tengah_atas', 'kanan_atas', 'tengah'), flashPosition ('dalam_modul', 'samping_kanan', 'samping_kiri', 'atas_modul', 'bawah_modul').",
      "3) [THIRD] FRAME, PORTS & FINGERPRINT: Especially if a frame/port photo is included, identify portType ('usb_c', 'micro_usb', 'lightning', or null if not visible), audioJack ('bawah', 'atas', 'tidak_ada', or null if not visible), sideFingerprint (true if power button on frame is flat/recessed scanner, false if clearly not e.g. in-display fingerprint or no FP, or null if frame not visible), and fingerprintPosition on back ('tengah_atas', 'dalam_modul_kamera', 'samping_modul', 'tidak_ada', or null if obscured/cropped). Remember: a clean back with no rear sensor can still have a side power-button sensor OR an in-display (under-screen) fingerprint sensor on AMOLED phones!",
      "4) [FOURTH] BODY SHAPE & MATERIAL (IGNORE COLOR!): Set frameEdge ('flat' boxy edges vs 'curved' rounded back edges, or null) and backFinish ('glossy', 'matte', 'glass', 'textured', or null). DO NOT identify a phone model based on color because colors vary and shift under lighting!",
      "5) [MODIFICATION CHECK]: Inspect whether the phone has a protective case (hasCase), skin/garskin/body sticker covering the back (hasSkinOrSticker), or signs of a non-original/aftermarket replacement back cover (possibleAftermarketBack, such as missing regulatory text, off-spec logo, or mismatched texture). Report in modifications: { hasCase, hasSkinOrSticker, possibleAftermarketBack, note }.",
      "6) FREE RECALL & HONESTY: List up to 4 likely Indonesian models in freeModelGuesses: [{ name, confidence (0.1-0.90), reason }]. If twin models exist (e.g. 4G/5G or A15/A15s) without legible code, keep confidence honest <= 0.65.",
      "7) Write 1-2 concise Indonesian sentences in visualReasoning referencing ONLY strong physical evidence (text/code, camera lenses/sizes, ports/buttons, body edge/material, or case/modification warning, never color).",
      "Return ONLY valid JSON with keys: detectedBrand, detectedCode, detectedModelName, ocrText, cameraText, cameraVisible, cameraCount, cameraStyle, cameraShape, cameraLayout, lensSizePattern, cameraPosition, cameraModuleWidthRatio, flashPosition, portType, audioJack, sideFingerprint, fingerprintPosition, frameEdge, backFinish, backDesign, modifications, freeModelGuesses, visualReasoning.",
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

    const ensemble = await runDualBrainStage1(c.env.AI, visionImages, stage1System, stage1User, 24_000);
    aiModelTag = ensemble.modelTag;
    features = ensemble.features;
    ensembleDisagreements = ensemble.disagreements;
    if (ensemble.modelsUsed.length >= 2) {
      activeSkills.push("konsensus-2-ai");
    }
  } catch {
    aiAvailable = false;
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

  const candidateCodes = [
    ...(features.detectedCode ? [features.detectedCode] : []),
    ...extractCodesFromText(`${features.ocrText ?? ""} ${modelHint ?? ""}`),
    ...(normalizeCode(modelHint) ? [normalizeCode(modelHint)!] : []),
  ].filter((code, idx, arr) => code.length >= 2 && arr.indexOf(code) === idx);

  for (const candidateCode of candidateCodes) {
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
      matched = usePartial.slice(0, 4).map((item) => {
        const model = modelById.get(item.id);
        const featureBoost = model
          ? evaluateModelPhysics(features, model, confusionsRes.results, correctionsRes.results).score * 0.2
          : 0;
        return {
          ...item,
          score: Number(Math.min(0.95, 0.74 + featureBoost).toFixed(3)),
          reason: `Cocok kode parsial ${item.code}`,
        };
      });
      matched.sort((a, b) => b.score - a.score);
    }
  }

  const nameHints = [features.detectedModelName, modelHint, features.ocrText].filter(
    (item): item is string => Boolean(item && item.trim().length >= 2),
  );
  if (!matched.length && nameHints.length > 0) {
    const scoredByName = new Map<string, { id: string; brand: string; model_name: string; code: string; score: number; reason?: string }>();
    for (const hint of nameHints) {
      for (const model of poolModels) {
        const s = modelNameScore(model, hint);
        if (s < 0.72) continue;
        const prev = scoredByName.get(model.id);
        if (!prev || s > prev.score) {
          scoredByName.set(model.id, {
            id: model.id,
            brand: model.brand,
            model_name: model.model_name,
            code: codeByModel.get(model.id) ?? "",
            score: s,
            reason: `Cocok dengan tulisan "${hint.slice(0, 36)}"`,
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
  if (!matched.length && aiAvailable) {
    const freeMatchedMap = new Map<string, AiCandidateGuess>();
    for (const freeGuess of features.freeModelGuesses ?? []) {
      let bestModel: ModelRow | null = null;
      let bestNameScore = 0;
      for (const model of poolModels) {
        const s = modelNameScore(model, freeGuess.name);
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

    const shortlist: ModelRow[] = [];
    const shortlistIds = new Set<string>();
    for (const idKey of freeMatchedMap.keys()) {
      const m = modelById.get(idKey);
      if (m && !shortlistIds.has(m.id) && shortlist.length < 5) {
        shortlist.push(m);
        shortlistIds.add(m.id);
      }
    }
    for (const item of physicsSorted) {
      if (shortlist.length >= 10) break;
      if (!shortlistIds.has(item.model.id)) {
        shortlist.push(item.model);
        shortlistIds.add(item.model.id);
      }
    }

    if (shortlist.length > 0) {
      try {
        const shortlistText = buildRichShortlistBlock(shortlist, codeByModel);
        const topShortlistIds = shortlist.slice(0, 4).map((m) => m.id);
        const stage2Images: VisionImageInput[] = [...visionImages];
        const attachedRefLabels: string[] = [];
        if (topShortlistIds.length > 0) {
          const refRows = await c.env.DB.prepare(
            `SELECT phone_model_id, image_key, source FROM phone_model_photos WHERE phone_model_id IN (${topShortlistIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY CASE source WHEN 'correction' THEN 0 ELSE 1 END, is_primary DESC, created_at DESC`,
          )
            .bind(...topShortlistIds)
            .all<{ phone_model_id: string; image_key: string; source: string }>();
          const pickedRefModels = new Set<string>();
          for (const ref of refRows.results) {
            if (pickedRefModels.has(ref.phone_model_id) || attachedRefLabels.length >= 2) continue;
            try {
              const obj = await c.env.PHOTOS.get(ref.image_key);
              if (!obj || obj.size === 0 || obj.size > 1_800_000) continue;
              const refBytes = new Uint8Array(await obj.arrayBuffer());
              const refMime = obj.httpMetadata?.contentType || "image/jpeg";
              const refModel = modelById.get(ref.phone_model_id);
              if (!refModel) continue;
              const label = `${refModel.brand} ${refModel.model_name} (id:${refModel.id})`;
              stage2Images.push({
                role: "reference_photo",
                label,
                dataUri: `data:${refMime};base64,${bytesToBase64(refBytes)}`,
              });
              attachedRefLabels.push(label);
              pickedRefModels.add(ref.phone_model_id);
            } catch {
              // Skip unreadable R2 reference photo without blocking verification.
            }
          }
        }
        if (attachedRefLabels.length > 0) {
          activeSkills.push("perbandingan-foto-referensi");
        }

        const stage2System = [
          "You are a STRICT visual QA auditor verifying smartphone models using concrete per-model catalog distinguishers.",
          "Compare ALL provided customer photos against EVERY distinguishing trait listed for each candidate: (1) camera module shape, lens count, lens size pattern, layout orientation, flash & MP text; (2) port type (USB-C vs Micro-USB vs Lightning), 3.5mm audio jack, rear vs side vs in-display (dalam_layar) fingerprint; (3) body edge (flat vs curved) & back finish. NEVER rely on color!",
          attachedRefLabels.length > 0
            ? "Reference photos labeled [FOTO REFERENSI DATABASE] are real back photos from the catalog/shop corrections. Compare the customer's camera module and back directly side-by-side against those reference photos."
            : "",
          "Rules:",
          "- Set verdict = 'strong_match' ONLY if camera module + lens sizes + ports/fingerprint (if visible) + body edge ALL clearly match AND it is NOT obscured by a case/skin/aftermarket backdoor (confidence 0.72-0.88).",
          "- If candidates are physical twins (tagged KEMBAR:...) and no exact code was read, you MUST be honest: use verdict = 'possible' (confidence <= 0.65) and state that model code is needed to be 100% sure.",
          "- Put any candidate whose camera bump, lens size/layout, port type, fingerprint location, or body edge DOES NOT visually match into rejectedIds with a concise Indonesian reason!",
          "- If NONE match the real camera & body in the photos, set noneMatch: true, verifiedMatches: [], and explain honestly in mismatchExplanation.",
          "Return ONLY valid JSON with keys: verifiedMatches ([{ id, verdict, confidence, reason }]), rejectedIds ([{ id, reason }]), noneMatch (boolean), mismatchExplanation (string or null), visualSummary (1 Indonesian sentence).",
        ]
          .filter(Boolean)
          .join(" ");

        const stage2BrandGuide = getBrandFieldGuide(effectiveBrand);
        const stage2Memory = buildShopMemoryBriefing(confusionsRes.results, modelById, effectiveBrand);
        const stage2User = [
          `Ringkasan inspeksi awal: ${features.visualReasoning ?? "-"}`,
          `Ciri terdeteksi: ${features.cameraCount ?? "?"} lensa, gaya ${features.cameraStyle ?? "-"}, pola ukuran lensa ${features.lensSizePattern ?? "-"}, bentuk ${features.cameraShape ?? "-"}, susunan ${features.cameraLayout ?? "-"}, port ${features.portType ?? "tidak terlihat"}, jack ${features.audioJack ?? "tidak terlihat"}, sidik jari belakang ${features.fingerprintPosition ?? "tidak terlihat"}, sidik jari samping ${features.sideFingerprint === null || features.sideFingerprint === undefined ? "tidak terlihat" : features.sideFingerprint ? "ya" : "tidak"}, tepi bodi ${features.frameEdge ?? "-"}, bahan ${features.backFinish ?? "-"}.`,
          features.modifications ? `PERINGATAN MODIFIKASI: ${JSON.stringify(features.modifications)}` : "",
          ensembleDisagreements.length ? `Perbedaan observasi antar-AI yang wajib dipastikan dari foto: ${ensembleDisagreements.join(", ")}.` : "",
          attachedRefLabels.length ? `Foto referensi terlampir untuk dibandingkan langsung: ${attachedRefLabels.join(", ")}.` : "",
          stage2BrandGuide,
          stage2Memory,
          "Kandidat katalog lengkap dengan ciri pembeda fisik:",
          shortlistText,
          "Kembalikan HANYA objek JSON valid tanpa markdown.",
        ]
          .filter(Boolean)
          .join("\n\n");

        const verification = await runStage2Verifier(c.env.AI, stage2Images, stage2System, stage2User, 20_000);
        const parsedVer = parseVerificationOutput(verification.text, shortlistIds);
        features.verifierRan = true;
        features.verifierRejectedAll = parsedVer.rejectedAll;
        features.mismatchExplanation = parsedVer.mismatchExplanation;
        activeSkills.push("verifikasi-visual-2-tahap");
        if (parsedVer.verifierReasoning && !features.visualReasoning) {
          features.visualReasoning = parsedVer.verifierReasoning;
        }
        if (parsedVer.guesses.length > 0) {
          features.rankedCandidates = parsedVer.guesses;
        } else if (freeMatchedMap.size > 0) {
          features.rankedCandidates = [...freeMatchedMap.values()];
        }
        aiModelTag = `${aiModelTag}+verified`;
      } catch {
        // Fall back to stage-1 guesses and physics scoring if verification times out.
        if (freeMatchedMap.size > 0) {
          features.rankedCandidates = [...freeMatchedMap.values()];
        }
      }
    }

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

  if (!matched.length && effectiveBrand && effectiveBrandModels.length > 0) {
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
  const compatibleSpareparts = best ? await listCompatibleSpareparts(c.env.DB, best.id) : [];
  const baseReason =
    features.visualReasoning ||
    (codeMatch === "exact"
      ? `Cocok persis dari ${features.detectedCode ? `kode model ${features.detectedCode}` : `nama model ${nameHints[0] ?? ""}`}.`
      : codeMatch === "partial"
        ? `Cocok sebagian dari ${features.detectedCode ? `kode ${features.detectedCode}` : `petunjuk ${nameHints[0] ?? ""}`}.`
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
  const scan = await c.env.DB.prepare("SELECT id,candidates FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, c.get("user").id)
    .first<{ id: string; candidates: string | null }>();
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
  const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, model.id);
  return c.json({
    data: {
      scanLogId: scanId,
      confirmedModelId: model.id,
      brand: model.brand,
      modelName: model.model_name,
      compatibleSpareparts,
    },
  });
});

scanRoutes.get("/scans/history", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT s.id,s.image_key,s.detected_code,s.code_match,s.camera_features,s.match_method,s.confidence,s.candidates,s.predicted_model_id,s.confirmed_model_id,s.is_corrected,s.created_at,m.brand,m.model_name FROM scan_logs s LEFT JOIN phone_models m ON m.id=COALESCE(s.confirmed_model_id, s.predicted_model_id) WHERE s.user_id=?1 ORDER BY s.created_at DESC LIMIT 100",
  )
    .bind(c.get("user").id)
    .all<Record<string, unknown>>();

  const scanIds = rows.results.map((row) => String(row.id));
  const clarificationsByScan = new Map<string, Record<string, unknown>[]>();
  if (scanIds.length) {
    const clarificationRows = await c.env.DB.prepare(
      `SELECT id,scan_log_id,question_key,question_text,options,answer,decided,created_at FROM scan_clarifications WHERE scan_log_id IN (${scanIds.map((_, i) => `?${i + 1}`).join(",")}) ORDER BY created_at`,
    )
      .bind(...scanIds)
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
    rows.results.map(async (row) => ({
      ...row,
      imageUrl: await signedFileUrl(String(row.image_key), c.env.JWT_SECRET),
      cameraFeatures: typeof row.camera_features === "string" ? JSON.parse(row.camera_features) : null,
      candidates: typeof row.candidates === "string" ? JSON.parse(row.candidates) : [],
      clarifications: clarificationsByScan.get(String(row.id)) ?? [],
    })),
  );
  return c.json({ data });
});

scanRoutes.get("/scans/learning-summary", async (c) => {
  const [corrections, confusions, byModel, counts, confirmCounts, scanStats, allModelsRes] = await Promise.all([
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
    c.env.DB.prepare("SELECT * FROM phone_models LIMIT 600").all<ModelRow>(),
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
  const scan = await c.env.DB.prepare("SELECT id,candidates FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, c.get("user").id)
    .first<{ id: string; candidates: string | null }>();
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

  const candidates = JSON.parse(scan.candidates ?? "[]") as CandidateOut[];
  const filteredCandidates =
    input.answer === null ? candidates : candidates.filter((candidate) => remaining.includes(candidate.id));
  const targetModelId = decidedModelId ?? filteredCandidates[0]?.id ?? null;
  const compatibleSpareparts = targetModelId ? await listCompatibleSpareparts(c.env.DB, targetModelId) : [];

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
    c.env.DB.prepare(
      "INSERT INTO phone_model_photos (id,phone_model_id,image_key,caption,is_primary,source,created_at) VALUES (?1,?2,?3,'Dikoreksi dari hasil pindai',0,'correction',?4)",
    ).bind(id(), input.correctModelId, scan.image_key, timestamp),
  ];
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
        "INSERT INTO phone_model_codes (id,phone_model_id,code,source,created_at) VALUES (?1,?2,?3,'correction',?4) ON CONFLICT(code) DO UPDATE SET phone_model_id=excluded.phone_model_id,source='correction'",
      ).bind(id(), input.correctModelId, codeToLearn, timestamp),
    );
  }
  await c.env.DB.batch(statements);
  const compatibleSpareparts = await listCompatibleSpareparts(c.env.DB, input.correctModelId);
  return c.json({
    data: {
      scanLogId: scanId,
      correctModelId: input.correctModelId,
      brand: correct.brand,
      modelName: correct.model_name,
      learned: true,
      message: "Koreksi tersimpan untuk referensi pindaian berikutnya.",
      compatibleSpareparts,
    },
  });
});
