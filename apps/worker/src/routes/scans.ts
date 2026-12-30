import { Hono } from "hono";
import { z } from "zod";
import { requireAuth, requireTrustedOrigin } from "../lib/auth";
import { base64ToBytes, bytesToBase64, sha256 } from "../lib/crypto";
import { fail, id, now, parseJson, signedFileUrl } from "../lib/http";
import { listCompatibleSpareparts } from "./catalog";
import type { AppEnv } from "../types";

type ModelRow = {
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

type AiCandidateGuess = {
  id: string;
  confidence: number;
  reason?: string;
};

type Features = {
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

const scanJsonSchema = z
  .object({
    imageBase64: z.string().min(20),
    mimeType: z.string().trim().max(40).optional(),
    brandHint: z.string().trim().max(60).nullable().optional(),
    modelHint: z.string().trim().max(80).nullable().optional(),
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

function extractCodesFromText(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const upper = raw.toUpperCase();
  const regex =
    /\b(?:SM-[A-Z0-9]{4,9}|CPH\d{4}|RMX\d{4}|P[A-Z]{2}M\d{2}|V\d{4}[A-Z]?|PD\d{4}[A-Z]?|M\d{4}[A-Z0-9]{3,7}|2\d{5,6}[A-Z0-9]{2,4}|X\d{3,4}[A-Z]{0,2}|A\d{4}|TA-\d{4}|XT\d{4}-?\d?|CG\d[A-Z]?|BG\d[A-Z]?|KG\d[A-Z]?|KI\d[A-Z]?|BF\d[A-Z]?|LG\d[A-Z]?|ZB\d{3}[A-Z]{1,2}|ZS\d{3}[A-Z]{1,2})\b/g;
  const found = upper.match(regex) ?? [];
  return [...new Set(found)];
}

function buildCatalogPromptBlock(models: ModelRow[], codeByModel: Map<string, string>, maxItems = 45): string {
  return models
    .slice(0, maxItems)
    .map((m) => {
      const code = codeByModel.get(m.id) ?? "-";
      const fp = m.fingerprint_position ?? (m.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
      return `${m.id}|${m.brand} ${m.model_name}|code:${code}|cam:${m.camera_count},${m.camera_shape ?? "-"},${m.camera_layout ?? "-"},${m.camera_position ?? "-"}|fp:${fp}`;
    })
    .join("\n");
}

function extractAiTextResponse(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (!raw || typeof raw !== "object") return "";
  const obj = raw as Record<string, unknown>;
  if (typeof obj.response === "string") return obj.response;
  if (typeof obj.result === "string") return obj.result;
  if (obj.response && typeof obj.response === "object") return JSON.stringify(obj.response);
  const choices = obj.choices as { message?: { content?: unknown } }[] | undefined;
  const firstContent = choices?.[0]?.message?.content;
  if (typeof firstContent === "string") return firstContent;
  if (Array.isArray(firstContent)) {
    return firstContent
      .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text?: unknown }).text ?? "") : ""))
      .join("\n");
  }
  return JSON.stringify(raw);
}

async function runSmartVision(
  ai: AppEnv["Bindings"]["AI"],
  dataUri: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 20_000,
): Promise<{ text: string; modelTag: string }> {
  const models: { id: keyof AiModels; tag: string; jsonMode: boolean }[] = [
    { id: "@cf/meta/llama-4-scout-17b-16e-instruct", tag: "llama-4-scout", jsonMode: true },
    { id: "@cf/google/gemma-3-12b-it", tag: "gemma-3-12b", jsonMode: false },
    { id: "@cf/meta/llama-3.2-11b-vision-instruct", tag: "llama-3.2-vision", jsonMode: false },
  ];

  let lastError: unknown = null;
  for (const entry of models) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const payload: Record<string, unknown> = {
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: userPrompt },
              { type: "image_url", image_url: { url: dataUri } },
            ],
          },
        ],
        max_tokens: 512,
        temperature: 0.1,
      };
      if (entry.jsonMode) {
        payload.response_format = { type: "json_object" };
      }
      const result = await Promise.race([
        ai.run(entry.id, payload as never),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`AI_TIMEOUT_${entry.tag}`)), timeoutMs);
        }),
      ]);
      const text = extractAiTextResponse(result);
      if (text && text.includes("{")) {
        return { text, modelTag: entry.tag };
      }
      lastError = new Error(`EMPTY_JSON_${entry.tag}`);
    } catch (err) {
      lastError = err;
      console.warn(`[Logix AI] ${entry.tag} failed:`, err instanceof Error ? err.message : String(err));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError ?? new Error("ALL_VISION_MODELS_FAILED");
}

type CandidateOut = {
  id: string;
  brand: string;
  modelName: string;
  code: string;
  score: number;
  reason?: string;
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

function normalizeCode(value: unknown) {
  return (
    String(value ?? "")
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "")
      .slice(0, 40) || null
  );
}

function normalizeText(value: unknown) {
  const text = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return text || null;
}

function normalizeShape(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  if (text.includes("square") || text.includes("kotak")) return "kotak";
  if (text.includes("rect") || text.includes("persegi")) return "persegi_panjang";
  if (text.includes("circle") || text.includes("round") || text.includes("bulat")) return "bulat";
  if (text.includes("pill") || text.includes("oval") || text.includes("pil")) return "pil";
  return text;
}

function normalizePosition(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  if (text.includes("top_left") || text.includes("left") || text.includes("kiri")) return "kiri_atas";
  if (text.includes("top_right") || text.includes("right") || text.includes("kanan")) return "kanan_atas";
  if (text.includes("top_center") || text.includes("tengah_atas")) return "tengah_atas";
  if (text.includes("center") || text.includes("middle") || text.includes("tengah")) return "tengah";
  return text;
}

function normalizeFlash(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  if (text.includes("inside") || text.includes("dalam")) return "dalam_modul";
  if (text.includes("right") || text.includes("samping_kanan") || text === "beside_module") return "samping_kanan";
  if (text.includes("left") || text.includes("samping_kiri")) return "samping_kiri";
  if (text.includes("above") || text.includes("atas")) return "atas_modul";
  if (text.includes("below") || text.includes("bawah")) return "bawah_modul";
  return text;
}

function normalizeFingerprint(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  if (text.includes("none") || text.includes("tidak") || text === "no" || text === "side" || text === "screen") {
    return "tidak_ada";
  }
  if (text.includes("inside") || text.includes("dalam_modul")) return "dalam_modul_kamera";
  if (text.includes("top_center") || text.includes("tengah_atas") || text.includes("upper")) return "tengah_atas";
  if (text.includes("back_center") || text.includes("tengah_punggung") || text.includes("center")) return "tengah_punggung";
  if (text.includes("beside") || text.includes("samping")) return "samping_modul";
  return text;
}

function normalizeLayout(value: unknown) {
  const text = normalizeText(value);
  if (!text) return null;
  if (text.includes("single") || text.includes("tunggal")) return "1-tunggal";
  if (text.includes("diag")) return "2-diagonal";
  if (text.includes("horiz")) return "2-horizontal";
  if (text.includes("triangle") || text.includes("segitiga")) return "3-segitiga";
  if (text.includes("vertical") || text.includes("vertikal")) return text.includes("3") ? "3-vertikal" : text.includes("4") ? "4-vertikal" : "2-vertikal";
  if (text.includes("grid") || text.includes("square") || text.includes("kotak")) return "4-kotak";
  return text.replaceAll("_", "-");
}

function parseVisionOutput(value: unknown): Features {
  const raw = typeof value === "string" ? value : JSON.stringify(value ?? "");
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }
  }
  const count = Number(parsed.cameraCount ?? parsed.camera_count);
  const ratio = Number(parsed.cameraModuleWidthRatio ?? parsed.camera_module_width_ratio ?? parsed.moduleWidthRatio);
  const detectedBrandRaw = normalizeBrandHint(parsed.detectedBrand ?? parsed.detected_brand ?? parsed.brand);
  const detectedModelNameRaw = String(parsed.detectedModelName ?? parsed.detected_model_name ?? parsed.modelName ?? "").trim();
  const ocrTextRaw = String(parsed.ocrText ?? parsed.ocr_text ?? parsed.stickerText ?? "").trim();
  const reasoningRaw = String(parsed.visualReasoning ?? parsed.visual_reasoning ?? parsed.reasoning ?? "").trim();

  const rawRanked = Array.isArray(parsed.rankedCandidates ?? parsed.ranked_candidates ?? parsed.candidates)
    ? ((parsed.rankedCandidates ?? parsed.ranked_candidates ?? parsed.candidates) as unknown[])
    : [];
  const rankedCandidates: AiCandidateGuess[] = [];
  for (const item of rawRanked.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const idVal = String(rec.id ?? rec.modelId ?? "").trim();
    if (!idVal) continue;
    const conf = Number(rec.confidence ?? rec.score ?? 0.65);
    rankedCandidates.push({
      id: idVal,
      confidence: Number.isFinite(conf) ? Math.max(0.05, Math.min(0.99, conf)) : 0.65,
      reason: rec.reason ? String(rec.reason).trim().slice(0, 140) : undefined,
    });
  }

  const directCode = normalizeCode(parsed.detectedCode ?? parsed.detected_code ?? parsed.modelCode);
  const ocrCodes = extractCodesFromText(`${ocrTextRaw} ${detectedModelNameRaw}`);

  return {
    cameraCount: Number.isFinite(count) && count >= 0 && count <= 10 ? Math.round(count) : null,
    cameraLayout: normalizeLayout(parsed.cameraLayout ?? parsed.camera_layout),
    cameraShape: normalizeShape(parsed.cameraShape ?? parsed.camera_shape),
    cameraPosition: normalizePosition(parsed.cameraPosition ?? parsed.camera_position),
    cameraModuleWidthRatio: Number.isFinite(ratio) && ratio > 0 && ratio <= 1 ? Number(ratio.toFixed(2)) : null,
    flashPosition: normalizeFlash(parsed.flashPosition ?? parsed.flash_position),
    fingerprintPosition: normalizeFingerprint(parsed.fingerprintPosition ?? parsed.fingerprint_position),
    detectedBrand: detectedBrandRaw,
    detectedCode: directCode ?? ocrCodes[0] ?? null,
    detectedModelName: detectedModelNameRaw ? detectedModelNameRaw.slice(0, 80) : null,
    ocrText: ocrTextRaw ? ocrTextRaw.slice(0, 240) : null,
    visualReasoning: reasoningRaw ? reasoningRaw.slice(0, 260) : null,
    rankedCandidates,
  };
}

function featuresSimilar(a: Features, bRaw: string | null) {
  if (!bRaw) return false;
  try {
    const b = parseVisionOutput(bRaw);
    let matches = 0;
    let compared = 0;
    const check = (x: unknown, y: unknown) => {
      if (x === null || x === undefined || y === null || y === undefined) return;
      compared++;
      if (String(x) === String(y)) matches++;
    };
    check(a.cameraCount, b.cameraCount);
    check(a.cameraShape, b.cameraShape);
    check(a.cameraPosition, b.cameraPosition);
    check(a.fingerprintPosition, b.fingerprintPosition);
    return compared >= 2 && matches / compared >= 0.65;
  } catch {
    return false;
  }
}

function scoreModel(
  features: Features,
  model: ModelRow,
  confusions: { wrong_model_id: string; correct_model_id: string; wrong_count: number; last_camera_features: string | null }[],
  corrections: { wrong_model_id: string | null; correct_model_id: string; camera_features: string | null }[],
) {
  let score = 0;
  let weight = 0;
  const compare = (actual: string | number | null, expected: string | number | null, points: number) => {
    if (actual === null || !expected) return;
    weight += points;
    if (String(actual).toLowerCase() === String(expected).toLowerCase()) score += points;
  };
  // PRD #23 weighting: fingerprint position + camera module shape/position carry highest weight, followed by lens count.
  const expectedFingerprint = model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada");
  compare(features.fingerprintPosition, expectedFingerprint, 0.25);
  compare(features.cameraShape, model.camera_shape, 0.2);
  compare(features.cameraPosition, model.camera_position, 0.17);
  compare(features.cameraCount, model.camera_count || null, 0.15);
  compare(features.cameraLayout, model.camera_layout, 0.1);
  compare(features.flashPosition, model.flash_position, 0.06);
  if (features.cameraModuleWidthRatio !== null && model.camera_module_width_ratio !== null) {
    weight += 0.07;
    const similarity = Math.max(0, 1 - Math.abs(features.cameraModuleWidthRatio - model.camera_module_width_ratio) / 0.35);
    score += 0.07 * similarity;
  }

  let result = weight ? score / weight : 0.35;

  // Apply learned confusion penalties/boosts from previous "Bukan ini" corrections.
  for (const pair of confusions) {
    const similar = !pair.last_camera_features || featuresSimilar(features, pair.last_camera_features);
    const factor = Math.min(0.18, pair.wrong_count * (similar ? 0.04 : 0.015));
    if (pair.wrong_model_id === model.id) result -= factor;
    if (pair.correct_model_id === model.id) result += factor;
  }

  for (const correction of corrections) {
    if (!featuresSimilar(features, correction.camera_features)) continue;
    if (correction.wrong_model_id === model.id) result -= 0.06;
    if (correction.correct_model_id === model.id) result += 0.08;
  }

  // Slight confidence calibration for models with correction history.
  if (model.correction_count > 0) {
    result += Math.min(0.03, model.correction_count * 0.008);
  }

  return Number(Math.max(0.05, Math.min(0.98, result)).toFixed(3));
}

const questionDefinitions: Record<
  string,
  { title: string; valueOf: (model: ModelRow) => string | null }
> = {
  fingerprint_position: {
    title: "Ada sensor sidik jari di punggung HP? Di mana posisinya?",
    valueOf: (model) => model.fingerprint_position ?? (model.has_back_fingerprint_sensor ? "tengah_atas" : "tidak_ada"),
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
  const hintBytes = new TextEncoder().encode(`|v2|${brandHint ?? ""}|${modelHint ?? ""}`);
  const combined = new Uint8Array(bytes.byteLength + hintBytes.byteLength);
  combined.set(bytes, 0);
  combined.set(hintBytes, bytes.byteLength);
  const photoHash = await sha256(combined);

  const duplicate = await c.env.DB.prepare(
    "SELECT id,image_key,candidates,confidence,detected_code,code_match,camera_features,match_method,predicted_model_id,confirmed_model_id FROM scan_logs WHERE user_id=?1 AND photo_hash=?2 ORDER BY created_at DESC LIMIT 1",
  )
    .bind(user.id, photoHash)
    .first<Record<string, unknown>>();
  if (duplicate) {
    const candidates = JSON.parse(String(duplicate.candidates ?? "[]")) as CandidateOut[];
    const topModelId = String(duplicate.confirmed_model_id ?? duplicate.predicted_model_id ?? candidates[0]?.id ?? "");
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

  // Load Cloudflare D1 catalog BEFORE calling Vision AI so the model grounds directly against our catalog.
  const [modelsRes, codeRowsRes, confusionsRes, correctionsRes] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM phone_models ORDER BY is_popular_id DESC,brand,model_name LIMIT 300").all<ModelRow>(),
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
  const brandFiltered = brandHint ? allModels.filter((model) => brandMatches(model.brand, brandHint!)) : allModels;
  const prePoolModels = brandFiltered.length > 0 ? brandFiltered : allModels;
  const modelById = new Map(allModels.map((model) => [model.id, model]));
  const codeByModel = new Map(codeRowsRes.results.map((row) => [row.phone_model_id, row.primary_code]));

  let features: Features = {
    cameraCount: null,
    cameraLayout: null,
    cameraShape: null,
    cameraPosition: null,
    cameraModuleWidthRatio: null,
    flashPosition: null,
    fingerprintPosition: null,
    detectedBrand: brandHint,
    detectedCode: null,
    detectedModelName: null,
    ocrText: null,
    visualReasoning: null,
    rankedCandidates: [],
  };
  let aiAvailable = true;
  let aiModelTag = "offline-d1";

  try {
    const catalogSnippet = brandHint
      ? buildCatalogPromptBlock(prePoolModels, codeByModel, 55)
      : buildCatalogPromptBlock(allModels, codeByModel, 60);
    const dataUri = `data:${mimeType};base64,${bytesToBase64(bytes)}`;

    const systemPrompt = [
      "You are an expert Indonesian smartphone repair technician and computer-vision identifier.",
      "Analyze the smartphone rear photo carefully:",
      "1) Read ALL text on back stickers, barcodes, IMEI labels, laser engravings, camera rings, and brand logos (put raw text into ocrText).",
      "2) Extract exact model code (like CPH2387, SM-A125F, RMX3201, V2111, 2201117TG, A2484) into detectedCode, and model name (like 'A57 2022', 'Redmi Note 11', 'Galaxy A12') into detectedModelName.",
      "3) Inspect physical rear cues: cameraCount (number of lenses), cameraLayout (1-tunggal, 2-vertikal, 2-diagonal, 2-horizontal, 3-vertikal, 3-segitiga, 4-kotak, 4-vertikal), cameraShape (kotak, persegi_panjang, bulat, pil), cameraPosition (kiri_atas, tengah_atas, kanan_atas, tengah), cameraModuleWidthRatio (0.10-0.90), flashPosition (dalam_modul, samping_kanan, samping_kiri, atas_modul, bawah_modul), fingerprintPosition (dalam_modul_kamera, tengah_atas, tengah_punggung, samping_modul, tidak_ada).",
      "4) Match against the provided database catalog list and return up to 4 best matching IDs in rankedCandidates: [{ id, confidence (0.0-0.99), reason (short Indonesian explanation) }]. ONLY use IDs that appear in the catalog list.",
      "5) Write a concise 1-sentence Indonesian explanation of what you saw in visualReasoning.",
      "Return ONLY valid JSON with keys: detectedBrand, detectedCode, detectedModelName, ocrText, cameraCount, cameraLayout, cameraShape, cameraPosition, cameraModuleWidthRatio, flashPosition, fingerprintPosition, visualReasoning, rankedCandidates.",
    ].join(" ");

    const userPrompt = [
      brandHint
        ? `Teknisi sudah memilih merek HP: "${brandHint}".`
        : "Merek HP belum dipilih teknisi. Deteksi merek dari logo, tulisan stiker, atau desain modul kamera.",
      modelHint ? `Catatan tambahan dari teknisi: "${modelHint}".` : "",
      "Katalog database HP (format: id|merek model|code|cam|fp):",
      catalogSnippet,
      "Kembalikan HANYA objek JSON valid tanpa markdown.",
    ]
      .filter(Boolean)
      .join("\n");

    const vision = await runSmartVision(c.env.AI, dataUri, systemPrompt, userPrompt);
    aiModelTag = vision.modelTag;
    features = parseVisionOutput(vision.text);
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
        const featureBoost = model ? scoreModel(features, model, confusionsRes.results, correctionsRes.results) * 0.2 : 0;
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

  if (!matched.length && aiAvailable) {
    const aiGuessMap = new Map<string, AiCandidateGuess>();
    for (const guess of features.rankedCandidates) {
      if (modelById.has(guess.id)) aiGuessMap.set(guess.id, guess);
    }

    const combinedCandidates = poolModels
      .map((model) => {
        const attrScore = scoreModel(features, model, confusionsRes.results, correctionsRes.results);
        const aiGuess = aiGuessMap.get(model.id);
        const fusedScore = aiGuess
          ? Number(Math.max(0.1, Math.min(0.97, aiGuess.confidence * 0.68 + attrScore * 0.32)).toFixed(3))
          : Number((attrScore * 0.82).toFixed(3));
        return {
          id: model.id,
          brand: model.brand,
          model_name: model.model_name,
          code: codeByModel.get(model.id) ?? "",
          score: fusedScore,
          reason: aiGuess?.reason,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    if (!brandHint) {
      for (const guess of features.rankedCandidates) {
        const model = modelById.get(guess.id);
        if (!model || combinedCandidates.some((c) => c.id === model.id)) continue;
        const attrScore = scoreModel(features, model, confusionsRes.results, correctionsRes.results);
        const fusedScore = Number(Math.max(0.1, Math.min(0.96, guess.confidence * 0.68 + attrScore * 0.32)).toFixed(3));
        combinedCandidates.push({
          id: model.id,
          brand: model.brand,
          model_name: model.model_name,
          code: codeByModel.get(model.id) ?? "",
          score: fusedScore,
          reason: guess.reason,
        });
      }
      combinedCandidates.sort((a, b) => b.score - a.score);
    }

    matched = combinedCandidates.slice(0, 4);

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

  const candidates: CandidateOut[] = matched.map((item) => ({
    id: item.id,
    brand: item.brand,
    modelName: item.model_name,
    code: item.code,
    score: item.score,
    ...(item.reason ? { reason: item.reason } : {}),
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
      "INSERT INTO scan_logs (id,image_key,photo_hash,detected_code,code_match,camera_features,match_method,layout_score,predicted_model_id,matched_photo_id,confidence,candidates,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14)",
    ).bind(
      scanId,
      imageKey,
      photoHash,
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

  const compatibleSpareparts = best ? await listCompatibleSpareparts(c.env.DB, best.id) : [];
  const reason =
    features.visualReasoning ||
    (codeMatch === "exact"
      ? `Cocok persis dari ${features.detectedCode ? `kode model ${features.detectedCode}` : `nama model ${nameHints[0] ?? ""}`}.`
      : codeMatch === "partial"
        ? `Cocok sebagian dari ${features.detectedCode ? `kode ${features.detectedCode}` : `petunjuk ${nameHints[0] ?? ""}`}.`
        : !aiAvailable && effectiveBrand && best
          ? `Kandidat ${effectiveBrand} dari database Cloudflare D1. Jawab pertanyaan ciri fisik di bawah atau pilih tipe yang sesuai.`
          : !aiAvailable
            ? "Pengenalan AI sedang tidak aktif. Pilih merek/tipe HP dari database Cloudflare atau ketik kode model."
            : best
              ? effectiveBrand
                ? `Dikenali dalam lini ${effectiveBrand} dari ciri fisik kamera, flash, dan sidik jari.`
                : "Dikenali dari kemiripan ciri fisik punggung (kamera, flash, sidik jari)."
              : "Belum dapat menentukan tipe HP, pilih dari daftar atau ketik kode model.");

  return c.json(
    {
      data: {
        scanLogId: scanId,
        imageKey,
        imageUrl: await signedFileUrl(imageKey, c.env.JWT_SECRET),
        brandHint: effectiveBrand,
        aiModel: aiModelTag,
        aiUsed: aiAvailable,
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
        manualRequired: !best || (!aiAvailable && codeMatch === "none"),
      },
    },
    201,
  );
});

scanRoutes.post("/scans/:id/confirm", requireTrustedOrigin, async (c) => {
  const input = await parseJson(c, confirmSchema);
  const scanId = c.req.param("id");
  const scan = await c.env.DB.prepare("SELECT id FROM scan_logs WHERE id=?1 AND user_id=?2")
    .bind(scanId, c.get("user").id)
    .first();
  if (!scan) fail(404, "NOT_FOUND", "Riwayat pindai tidak ditemukan.");
  const model = await c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
    .bind(input.modelId)
    .first<{ id: string; brand: string; model_name: string }>();
  if (!model) fail(404, "MODEL_NOT_FOUND", "Tipe HP tidak ditemukan.");
  await c.env.DB.prepare("UPDATE scan_logs SET confirmed_model_id=?1 WHERE id=?2").bind(model.id, scanId).run();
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
  const [corrections, confusions, byModel, counts, confirmCounts] = await Promise.all([
    c.env.DB.prepare(
      "SELECT sc.id,sc.detected_code,sc.correct_code,sc.created_at,w.brand AS wrong_brand,w.model_name AS wrong_model,r.id AS correct_model_id,r.brand AS correct_brand,r.model_name AS correct_model FROM scan_corrections sc LEFT JOIN phone_models w ON w.id=sc.wrong_model_id JOIN phone_models r ON r.id=sc.correct_model_id ORDER BY sc.created_at DESC LIMIT 30",
    ).all(),
    c.env.DB.prepare(
      "SELECT mc.wrong_count,mc.updated_at,w.id AS wrong_model_id,w.brand AS wrong_brand,w.model_name AS wrong_model,c.id AS correct_model_id,c.brand AS correct_brand,c.model_name AS correct_model FROM model_confusions mc JOIN phone_models w ON w.id=mc.wrong_model_id JOIN phone_models c ON c.id=mc.correct_model_id ORDER BY mc.wrong_count DESC LIMIT 20",
    ).all(),
    c.env.DB.prepare(
      "SELECT m.id,m.brand,m.model_name,m.correction_count,(SELECT COUNT(*) FROM phone_model_photos p WHERE p.phone_model_id=m.id) AS photo_count FROM phone_models m WHERE m.correction_count>0 ORDER BY m.correction_count DESC, photo_count ASC LIMIT 20",
    ).all(),
    c.env.DB.prepare("SELECT COUNT(*) AS corrections FROM scan_corrections").first<{ corrections: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS confirmations FROM catalog_attribute_confirmations").first<{ confirmations: number }>(),
  ]);
  return c.json({
    data: {
      correctionCount: counts?.corrections ?? 0,
      confirmedAttributesCount: confirmCounts?.confirmations ?? 0,
      recentCorrections: corrections.results,
      frequentConfusions: confusions.results,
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
  const correct = await c.env.DB.prepare("SELECT id,brand,model_name FROM phone_models WHERE id=?1")
    .bind(input.correctModelId)
    .first<{ id: string; brand: string; model_name: string }>();
  if (!correct) fail(404, "MODEL_NOT_FOUND", "Tipe HP tujuan koreksi tidak ditemukan.");

  const wrongId = String(scan.predicted_model_id ?? "") || null;
  const detectedCode = normalizeCode(scan.detected_code);
  const codeToLearn = normalizeCode(input.correctCode) ?? detectedCode;

  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO scan_corrections (id,scan_log_id,wrong_model_id,correct_model_id,detected_code,correct_code,camera_features,photo_hash,user_id,created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
    ).bind(
      id(),
      scanId,
      wrongId,
      input.correctModelId,
      detectedCode,
      codeToLearn,
      scan.camera_features ?? null,
      scan.photo_hash ?? null,
      user.id,
      timestamp,
    ),
    c.env.DB.prepare("UPDATE scan_logs SET confirmed_model_id=?1,is_corrected=1 WHERE id=?2").bind(input.correctModelId, scanId),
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
      message: "Koreksi tersimpan, pindaian berikutnya sudah belajar.",
      compatibleSpareparts,
    },
  });
});
