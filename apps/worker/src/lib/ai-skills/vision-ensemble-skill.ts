/**
 * Skill 4: Dual-Brain Vision Consensus & Verification Skill.
 * Runs Google Gemma 4 26B-A4B (primary deep visual reasoning model) and Meta Llama 4 Scout 17B
 * in parallel on Cloudflare Workers AI, merges their independent visual observations & OCR,
 * flags disagreements honestly, and performs Stage-2 pixel-vs-catalog verification.
 */

import type { AppEnv } from "../../types";
import {
  hasBackFingerprint,
  normalizeCameraStyle,
  normalizeCode,
  normalizeFingerprint,
  normalizeFlash,
  normalizeFrameEdge,
  normalizeLayout,
  normalizePosition,
  normalizeShape,
  type AiCandidateGuess,
  type Features,
  type FreeModelGuess,
  type VerifierVerdict,
} from "../scan-scoring";
import { extractCameraTextClues, extractCodesFromText } from "./ocr-camera-text-skill";

export type VisionModelConfig = {
  id: keyof AiModels;
  tag: string;
  jsonMode: boolean;
  maxTokens: number;
  enableThinking?: boolean;
};

export const PRIMARY_ENSEMBLE_MODELS: VisionModelConfig[] = [
  {
    id: "@cf/google/gemma-4-26b-a4b-it",
    tag: "gemma-4-26b",
    jsonMode: false,
    maxTokens: 1600,
    enableThinking: true,
  },
  {
    id: "@cf/meta/llama-4-scout-17b-16e-instruct",
    tag: "llama-4-scout",
    jsonMode: true,
    maxTokens: 650,
  },
];

export const FALLBACK_VISION_MODELS: VisionModelConfig[] = [
  { id: "@cf/google/gemma-3-12b-it", tag: "gemma-3-12b", jsonMode: false, maxTokens: 650 },
  { id: "@cf/meta/llama-3.2-11b-vision-instruct", tag: "llama-3.2-vision", jsonMode: false, maxTokens: 600 },
];

export function extractAiTextResponse(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (!raw || typeof raw !== "object") return "";
  const obj = raw as Record<string, unknown>;
  if (typeof obj.response === "string") return obj.response;
  if (typeof obj.result === "string") return obj.result;
  if (obj.response && typeof obj.response === "object") return JSON.stringify(obj.response);
  const choices = obj.choices as
    | { message?: { content?: unknown; reasoning_content?: unknown } }[]
    | undefined;
  const msg = choices?.[0]?.message;
  const firstContent = msg?.content;
  if (typeof firstContent === "string" && firstContent.trim()) return firstContent;
  if (Array.isArray(firstContent)) {
    const joined = firstContent
      .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text?: unknown }).text ?? "") : ""))
      .join("\n")
      .trim();
    if (joined) return joined;
  }
  if (typeof msg?.reasoning_content === "string" && msg.reasoning_content.includes("{")) {
    return msg.reasoning_content;
  }
  return JSON.stringify(raw);
}

export function parseJsonObject(value: unknown): Record<string, unknown> {
  const raw = typeof value === "string" ? value : JSON.stringify(value ?? "");
  // Strip optional markdown code fences around JSON output.
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    const direct = JSON.parse(candidate);
    if (direct && typeof direct === "object") return direct as Record<string, unknown>;
  } catch {
    // Fall through to outermost brace scan.
  }
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(candidate.slice(start, end + 1));
      if (sliced && typeof sliced === "object") return sliced as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

export function normalizeVerdict(value: unknown): VerifierVerdict | undefined {
  const clean = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (clean === "strong_match" || clean === "strong" || clean === "match") return "strong_match";
  if (clean === "possible" || clean === "partial" || clean === "maybe") return "possible";
  if (clean === "mismatch" || clean === "reject" || clean === "rejected" || clean === "no_match") return "mismatch";
  return undefined;
}

export function normalizeBrandHintValue(value: unknown): string | null {
  const cleaned = String(value ?? "").trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === "tidak tahu" || lower === "lainnya" || lower === "semua" || lower === "auto" || lower === "null") {
    return null;
  }
  return cleaned.slice(0, 60);
}

export function parseStage1Output(value: unknown): Features {
  const parsed = parseJsonObject(value);
  const count = Number(parsed.cameraCount ?? parsed.camera_count);
  const ratio = Number(parsed.cameraModuleWidthRatio ?? parsed.camera_module_width_ratio ?? parsed.moduleWidthRatio);
  const cameraVisibleRaw = parsed.cameraVisible ?? parsed.camera_visible;
  const cameraVisible = typeof cameraVisibleRaw === "boolean" ? cameraVisibleRaw : null;
  const detectedBrandRaw = normalizeBrandHintValue(parsed.detectedBrand ?? parsed.detected_brand ?? parsed.brand);
  const detectedModelNameRaw = String(parsed.detectedModelName ?? parsed.detected_model_name ?? parsed.modelName ?? "").trim();
  const ocrTextRaw = String(parsed.ocrText ?? parsed.ocr_text ?? parsed.stickerText ?? "").trim();
  const reasoningRaw = String(parsed.visualReasoning ?? parsed.visual_reasoning ?? parsed.reasoning ?? "").trim();
  const backDesignRaw = String(parsed.backDesign ?? parsed.back_design ?? "").trim();

  const rawFree = Array.isArray(parsed.freeModelGuesses ?? parsed.free_model_guesses ?? parsed.likelyModels)
    ? ((parsed.freeModelGuesses ?? parsed.free_model_guesses ?? parsed.likelyModels) as unknown[])
    : [];
  const freeModelGuesses: FreeModelGuess[] = [];
  for (const item of rawFree.slice(0, 5)) {
    if (typeof item === "string" && item.trim()) {
      freeModelGuesses.push({ name: item.trim().slice(0, 60), confidence: 0.65 });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const nameVal = String(rec.name ?? rec.model ?? rec.modelName ?? "").trim();
    if (!nameVal) continue;
    const conf = Number(rec.confidence ?? rec.score ?? 0.62);
    freeModelGuesses.push({
      name: nameVal.slice(0, 60),
      confidence: Number.isFinite(conf) ? Math.max(0.1, Math.min(0.95, conf)) : 0.62,
      reason: rec.reason ? String(rec.reason).trim().slice(0, 140) : undefined,
    });
  }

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
      verdict: normalizeVerdict(rec.verdict),
      reason: rec.reason ? String(rec.reason).trim().slice(0, 140) : undefined,
    });
  }

  const textClues = extractCameraTextClues(`${ocrTextRaw} ${detectedModelNameRaw}`);
  const directCode = normalizeCode(parsed.detectedCode ?? parsed.detected_code ?? parsed.modelCode);
  const parsedCount = Number.isFinite(count) && count >= 0 && count <= 10 ? Math.round(count) : null;

  return {
    cameraVisible,
    cameraCount: parsedCount ?? textClues.impliedLensCount,
    cameraLayout: normalizeLayout(parsed.cameraLayout ?? parsed.camera_layout),
    cameraShape: normalizeShape(parsed.cameraShape ?? parsed.camera_shape),
    cameraStyle: normalizeCameraStyle(parsed.cameraStyle ?? parsed.camera_style),
    cameraPosition: normalizePosition(parsed.cameraPosition ?? parsed.camera_position),
    cameraModuleWidthRatio: Number.isFinite(ratio) && ratio > 0 && ratio <= 1 ? Number(ratio.toFixed(2)) : null,
    flashPosition: normalizeFlash(parsed.flashPosition ?? parsed.flash_position),
    fingerprintPosition: normalizeFingerprint(parsed.fingerprintPosition ?? parsed.fingerprint_position),
    frameEdge: normalizeFrameEdge(parsed.frameEdge ?? parsed.frame_edge),
    backDesign: backDesignRaw ? backDesignRaw.slice(0, 140) : null,
    detectedBrand: detectedBrandRaw,
    detectedCode: directCode ?? textClues.codes[0] ?? null,
    detectedModelName: detectedModelNameRaw ? detectedModelNameRaw.slice(0, 80) : null,
    ocrText: ocrTextRaw ? ocrTextRaw.slice(0, 240) : null,
    visualReasoning: reasoningRaw ? reasoningRaw.slice(0, 280) : null,
    freeModelGuesses,
    rankedCandidates,
  };
}

/**
 * Merges independent observations from two distinct vision architectures (e.g., Gemma 4 26B + Llama 4 Scout).
 * Boosts consensus guesses, combines OCR text, and preserves primary Gemma 4 observations while
 * tracking any disagreements honestly.
 */
export function mergeEnsembleObservations(
  primary: Features,
  secondary: Features,
): { merged: Features; disagreements: string[] } {
  const disagreements: string[] = [];

  // Combine OCR strings & codes from both brains so a sticker read by either model is never missed!
  const combinedOcr = [primary.ocrText, secondary.ocrText]
    .filter((s): s is string => Boolean(s && s.trim()))
    .filter((s, idx, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === idx)
    .join(" | ")
    .slice(0, 240) || null;
  const combinedCodes = extractCodesFromText(`${primary.detectedCode ?? ""} ${secondary.detectedCode ?? ""} ${combinedOcr ?? ""}`);

  // Fingerprint consensus: check if both models observed the back fingerprint area and disagree.
  const fpA = hasBackFingerprint(primary.fingerprintPosition);
  const fpB = hasBackFingerprint(secondary.fingerprintPosition);
  let fingerprintPosition = primary.fingerprintPosition ?? secondary.fingerprintPosition;
  if (fpA !== null && fpB !== null && fpA !== fpB) {
    disagreements.push("sidik jari belakang belum sepakat antar-AI");
    // Prefer primary (Gemma 4 26B) observation, but keep disagreement noted for honest scoring.
    fingerprintPosition = primary.fingerprintPosition;
  }

  // Camera count consensus (also cross-checked with OCR camera text like "TRIPLE CAMERA").
  const textClues = extractCameraTextClues(combinedOcr);
  let cameraCount = primary.cameraCount ?? secondary.cameraCount;
  if (primary.cameraCount !== null && secondary.cameraCount !== null && primary.cameraCount !== secondary.cameraCount) {
    disagreements.push(`jumlah lensa (${primary.cameraCount} vs ${secondary.cameraCount})`);
    cameraCount = textClues.impliedLensCount ?? primary.cameraCount;
  } else if (cameraCount === null && textClues.impliedLensCount !== null) {
    cameraCount = textClues.impliedLensCount;
  }

  // Frame edge consensus.
  let frameEdge = primary.frameEdge ?? secondary.frameEdge ?? null;
  if (primary.frameEdge && secondary.frameEdge && primary.frameEdge !== secondary.frameEdge) {
    disagreements.push("bentuk pinggir bodi belum sepakat");
    frameEdge = primary.frameEdge;
  }

  // Camera style consensus.
  const cameraStyle = primary.cameraStyle ?? secondary.cameraStyle ?? null;
  if (primary.cameraStyle && secondary.cameraStyle && primary.cameraStyle !== secondary.cameraStyle) {
    disagreements.push("gaya modul kamera perlu verifikasi");
  }

  // Combine free-recall guesses; boost models independently recognized by BOTH Gemma 4 and Llama 4!
  const guessMap = new Map<string, FreeModelGuess & { votes: number }>();
  const addGuesses = (list: FreeModelGuess[] | undefined, weight: number) => {
    for (const g of list ?? []) {
      const key = g.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key) continue;
      const prev = guessMap.get(key);
      if (prev) {
        prev.votes += 1;
        prev.confidence = Number(Math.min(0.92, Math.max(prev.confidence, g.confidence) + 0.10).toFixed(3));
        if (!prev.reason && g.reason) prev.reason = g.reason;
      } else {
        guessMap.set(key, {
          name: g.name,
          confidence: Number(Math.min(0.88, g.confidence * weight).toFixed(3)),
          reason: g.reason,
          votes: 1,
        });
      }
    }
  };
  addGuesses(primary.freeModelGuesses, 1.0);
  addGuesses(secondary.freeModelGuesses, 0.92);
  const mergedFreeGuesses = [...guessMap.values()]
    .sort((a, b) => (b.votes !== a.votes ? b.votes - a.votes : b.confidence - a.confidence))
    .slice(0, 6)
    .map(({ name, confidence, reason, votes }) => ({
      name,
      confidence,
      reason: votes >= 2 ? `Sepakat 2 AI: ${reason ?? name}` : reason,
    }));

  const merged: Features = {
    cameraVisible: primary.cameraVisible ?? secondary.cameraVisible ?? null,
    cameraCount,
    cameraLayout: primary.cameraLayout ?? secondary.cameraLayout,
    cameraShape: primary.cameraShape ?? secondary.cameraShape,
    cameraStyle,
    cameraPosition: primary.cameraPosition ?? secondary.cameraPosition,
    cameraModuleWidthRatio: primary.cameraModuleWidthRatio ?? secondary.cameraModuleWidthRatio,
    flashPosition: primary.flashPosition ?? secondary.flashPosition,
    fingerprintPosition,
    frameEdge,
    backDesign: primary.backDesign ?? secondary.backDesign ?? null,
    detectedBrand: primary.detectedBrand ?? secondary.detectedBrand,
    detectedCode: primary.detectedCode ?? secondary.detectedCode ?? combinedCodes[0] ?? null,
    detectedModelName: primary.detectedModelName ?? secondary.detectedModelName,
    ocrText: combinedOcr,
    visualReasoning: primary.visualReasoning ?? secondary.visualReasoning,
    freeModelGuesses: mergedFreeGuesses,
    rankedCandidates: primary.rankedCandidates.length ? primary.rankedCandidates : secondary.rankedCandidates,
  };

  return { merged, disagreements };
}

async function runSingleVisionModel(
  ai: AppEnv["Bindings"]["AI"],
  entry: VisionModelConfig,
  dataUri: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs: number,
): Promise<{ text: string; modelTag: string }> {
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
      max_tokens: entry.maxTokens,
      temperature: 0.1,
    };
    if (entry.jsonMode) {
      payload.response_format = { type: "json_object" };
    }
    if (entry.enableThinking !== undefined) {
      payload.chat_template_kwargs = { enable_thinking: entry.enableThinking };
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
    throw new Error(`EMPTY_JSON_${entry.tag}`);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runDualBrainStage1(
  ai: AppEnv["Bindings"]["AI"],
  dataUri: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 22_000,
): Promise<{ features: Features; modelTag: string; disagreements: string[]; modelsUsed: string[] }> {
  // Run Gemma 4 26B and Llama 4 Scout in parallel for independent dual-architecture visual consensus!
  const results = await Promise.allSettled(
    PRIMARY_ENSEMBLE_MODELS.map((model) => runSingleVisionModel(ai, model, dataUri, systemPrompt, userPrompt, timeoutMs)),
  );

  const succeeded: { features: Features; tag: string }[] = [];
  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    if (res.status === "fulfilled") {
      succeeded.push({ features: parseStage1Output(res.value.text), tag: res.value.modelTag });
    } else {
      console.warn(
        `[Logix AI Skill] ${PRIMARY_ENSEMBLE_MODELS[i].tag} failed:`,
        res.reason instanceof Error ? res.reason.message : String(res.reason),
      );
    }
  }

  if (succeeded.length >= 2) {
    const { merged, disagreements } = mergeEnsembleObservations(succeeded[0].features, succeeded[1].features);
    return {
      features: merged,
      modelTag: `${succeeded[0].tag}+${succeeded[1].tag}`,
      disagreements,
      modelsUsed: [succeeded[0].tag, succeeded[1].tag],
    };
  }
  if (succeeded.length === 1) {
    return {
      features: succeeded[0].features,
      modelTag: succeeded[0].tag,
      disagreements: [],
      modelsUsed: [succeeded[0].tag],
    };
  }

  // Fallback chain if both primary models failed (e.g. offline test / edge error).
  let lastError: unknown = null;
  for (const fallback of FALLBACK_VISION_MODELS) {
    try {
      const res = await runSingleVisionModel(ai, fallback, dataUri, systemPrompt, userPrompt, timeoutMs);
      return {
        features: parseStage1Output(res.text),
        modelTag: res.modelTag,
        disagreements: [],
        modelsUsed: [res.modelTag],
      };
    } catch (err) {
      lastError = err;
      console.warn(`[Logix AI Skill] fallback ${fallback.tag} failed:`, err instanceof Error ? err.message : String(err));
    }
  }
  throw lastError ?? new Error("ALL_VISION_MODELS_FAILED");
}

export async function runStage2Verifier(
  ai: AppEnv["Bindings"]["AI"],
  dataUri: string,
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 18_000,
): Promise<{ text: string; modelTag: string }> {
  // Prefer Gemma 4 26B for deep visual verification, falling back seamlessly to Llama 4 Scout / Gemma 3.
  const order = [...PRIMARY_ENSEMBLE_MODELS, ...FALLBACK_VISION_MODELS];
  let lastError: unknown = null;
  for (const entry of order) {
    try {
      return await runSingleVisionModel(ai, entry, dataUri, systemPrompt, userPrompt, timeoutMs);
    } catch (err) {
      lastError = err;
      console.warn(`[Logix AI Verifier] ${entry.tag} failed:`, err instanceof Error ? err.message : String(err));
    }
  }
  throw lastError ?? new Error("ALL_VERIFIER_MODELS_FAILED");
}
