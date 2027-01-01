import type { AppEnv } from "../../types";
import {
  hasBackFingerprint,
  normalizeAudioJack,
  normalizeBackFinish,
  normalizeCameraStyle,
  normalizeCode,
  normalizeFingerprint,
  normalizeFlash,
  normalizeFrameEdge,
  normalizeLayout,
  normalizeLensSizePattern,
  normalizePortType,
  normalizePosition,
  normalizeShape,
  type AiCandidateGuess,
  type Features,
  type FreeModelGuess,
  type ModificationSignals,
  type VerifierVerdict,
} from "../scan-scoring";
import {
  listAiGatewayTargets,
  runAiGatewayVisionWithFallback,
  type AiGatewayPoolConfig,
} from "./ai-gateway-pool";
import {
  GEMINI_VISION_MODELS,
  GeminiPoolExhaustedError,
  callGeminiVisionModel,
  isGeminiModelCoolingDown,
  runGeminiVisionWithFallback,
  type AiGatewayGeminiConfig,
  type GeminiFetchFn,
} from "./gemini-vision";
import { extractCameraTextClues, extractCodesFromText } from "./ocr-camera-text-skill";

export type VisionImageInput = {
  role: "full_back" | "camera_closeup" | "frame_ports" | "reference_photo";
  dataUri: string;
  label?: string;
};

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
    maxTokens: 900,
    enableThinking: false,
  },
  {
    id: "@cf/meta/llama-4-scout-17b-16e-instruct",
    tag: "llama-4-scout",
    jsonMode: true,
    maxTokens: 700,
  },
];

export const FALLBACK_VISION_MODELS: VisionModelConfig[] = [
  { id: "@cf/meta/llama-3.2-11b-vision-instruct", tag: "llama-3.2-vision", jsonMode: false, maxTokens: 600 },
];

export function isQuotaExhaustedError(err: unknown): boolean {
  if (err instanceof GeminiPoolExhaustedError) return err.quotaExhausted;
  const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
  return (
    msg.includes("4006") ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("daily free allocation") ||
    (msg.includes("neuron") && (msg.includes("used up") || msg.includes("exceeded") || msg.includes("limit")))
  );
}

export function shouldConsultSecondary(primary: Features): boolean {
  if (primary.detectedCode) return true;
  if (primary.cameraVisible === false) return true;
  if (primary.cameraCount === null || !primary.cameraShape) return true;
  if (!primary.detectedBrand) return true;
  if (primary.modifications?.hasCase || primary.modifications?.hasSkinOrSticker) return true;
  const topGuessConf = primary.freeModelGuesses?.[0]?.confidence ?? 0;
  return topGuessConf < 0.7;
}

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
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    const direct = JSON.parse(candidate);
    if (direct && typeof direct === "object") return direct as Record<string, unknown>;
  } catch {
    // Fall back to brace-slicing when the response wraps JSON in prose.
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

function parseModifications(parsed: Record<string, unknown>): ModificationSignals | null {
  const raw = (parsed.modifications ?? parsed.modificationSignals) as Record<string, unknown> | undefined;
  const hasCase = Boolean(raw?.hasCase ?? raw?.has_case ?? parsed.hasCase ?? parsed.has_case);
  const hasSkinOrSticker = Boolean(
    raw?.hasSkinOrSticker ?? raw?.has_skin_or_sticker ?? parsed.hasSkinOrSticker ?? parsed.has_skin_or_sticker,
  );
  const possibleAftermarketBack = Boolean(
    raw?.possibleAftermarketBack ??
      raw?.possible_aftermarket_back ??
      parsed.possibleAftermarketBack ??
      parsed.possible_aftermarket_back,
  );
  const noteRaw = String(raw?.note ?? parsed.modificationNote ?? "").trim();
  if (!hasCase && !hasSkinOrSticker && !possibleAftermarketBack && !noteRaw) return null;
  return {
    hasCase,
    hasSkinOrSticker,
    possibleAftermarketBack,
    note: noteRaw ? noteRaw.slice(0, 140) : null,
  };
}

function truncateCleanText(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen);
  const lastPeriod = slice.lastIndexOf(".");
  if (lastPeriod >= Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 40 ? slice.slice(0, lastSpace) : slice).trim();
}

export function parseStage1Output(value: unknown): Features {
  const parsed = parseJsonObject(value);
  const count = Number(parsed.cameraCount ?? parsed.camera_count);
  const ratio = Number(parsed.cameraModuleWidthRatio ?? parsed.camera_module_width_ratio ?? parsed.moduleWidthRatio);
  const cameraVisibleRaw = parsed.cameraVisible ?? parsed.camera_visible;
  const cameraVisible = typeof cameraVisibleRaw === "boolean" ? cameraVisibleRaw : null;
  const sideFpRaw = parsed.sideFingerprint ?? parsed.side_fingerprint;
  const sideFingerprint = typeof sideFpRaw === "boolean" ? sideFpRaw : null;
  const detectedBrandRaw = normalizeBrandHintValue(parsed.detectedBrand ?? parsed.detected_brand ?? parsed.brand);
  const detectedModelNameRaw = String(parsed.detectedModelName ?? parsed.detected_model_name ?? parsed.modelName ?? "").trim();
  const ocrTextRaw = String(parsed.ocrText ?? parsed.ocr_text ?? parsed.stickerText ?? "").trim();
  const cameraTextRaw = String(parsed.cameraText ?? parsed.camera_text ?? "").trim();
  const reasoningRaw = String(parsed.visualReasoning ?? parsed.visual_reasoning ?? parsed.reasoning ?? "").trim();
  const backColorRaw = String(parsed.backColor ?? parsed.back_color ?? parsed.bodyColor ?? "").trim();
  const backDesignRaw = String(parsed.backDesign ?? parsed.back_design ?? "").trim();
  const microDetailsRaw = String(parsed.microDetails ?? parsed.micro_details ?? parsed.smallDetails ?? "").trim();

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

  const allText = `${ocrTextRaw} ${cameraTextRaw} ${detectedModelNameRaw}`;
  const textClues = extractCameraTextClues(allText);
  const directCode = normalizeCode(parsed.detectedCode ?? parsed.detected_code ?? parsed.modelCode);
  const parsedCount = Number.isFinite(count) && count >= 0 && count <= 10 ? Math.round(count) : null;

  const rawShapeStr = String(parsed.cameraShape ?? parsed.camera_shape ?? "").toLowerCase();
  const normalizedLayout =
    normalizeLayout(parsed.cameraLayout ?? parsed.camera_layout) ??
    (rawShapeStr.includes("diag") ? "2-diagonal" : null);
  const normalizedShape =
    normalizeShape(parsed.cameraShape ?? parsed.camera_shape) ??
    (rawShapeStr.includes("diag") ? "kotak" : null);

  return {
    cameraVisible,
    cameraCount: parsedCount ?? textClues.impliedLensCount,
    cameraLayout: normalizedLayout,
    cameraShape: normalizedShape,
    cameraStyle: normalizeCameraStyle(parsed.cameraStyle ?? parsed.camera_style),
    lensSizePattern: normalizeLensSizePattern(parsed.lensSizePattern ?? parsed.lens_size_pattern),
    cameraPosition: normalizePosition(parsed.cameraPosition ?? parsed.camera_position),
    cameraModuleWidthRatio: Number.isFinite(ratio) && ratio > 0 && ratio <= 1 ? Number(ratio.toFixed(2)) : null,
    flashPosition: normalizeFlash(parsed.flashPosition ?? parsed.flash_position),
    cameraText: cameraTextRaw ? cameraTextRaw.slice(0, 120) : null,
    fingerprintPosition: normalizeFingerprint(parsed.fingerprintPosition ?? parsed.fingerprint_position),
    sideFingerprint,
    portType: normalizePortType(parsed.portType ?? parsed.port_type),
    audioJack: normalizeAudioJack(parsed.audioJack ?? parsed.audio_jack),
    frameEdge: normalizeFrameEdge(parsed.frameEdge ?? parsed.frame_edge),
    backFinish: normalizeBackFinish(parsed.backFinish ?? parsed.back_finish),
    backColor: backColorRaw ? backColorRaw.slice(0, 80) : null,
    backDesign: backDesignRaw ? backDesignRaw.slice(0, 140) : null,
    microDetails: microDetailsRaw ? microDetailsRaw.slice(0, 220) : null,
    modifications: parseModifications(parsed),
    detectedBrand: detectedBrandRaw,
    detectedCode: directCode ?? textClues.codes[0] ?? null,
    detectedModelName: detectedModelNameRaw ? detectedModelNameRaw.slice(0, 80) : null,
    ocrText: ocrTextRaw ? ocrTextRaw.slice(0, 240) : null,
    visualReasoning: reasoningRaw ? truncateCleanText(reasoningRaw, 340) : null,
    freeModelGuesses,
    rankedCandidates,
  };
}

function mergeModifications(
  a: ModificationSignals | null | undefined,
  b: ModificationSignals | null | undefined,
): ModificationSignals | null {
  if (!a && !b) return null;
  const hasCase = Boolean(a?.hasCase || b?.hasCase);
  const hasSkinOrSticker = Boolean(a?.hasSkinOrSticker || b?.hasSkinOrSticker);
  const possibleAftermarketBack = Boolean(a?.possibleAftermarketBack || b?.possibleAftermarketBack);
  const note = a?.note ?? b?.note ?? null;
  if (!hasCase && !hasSkinOrSticker && !possibleAftermarketBack && !note) return null;
  return { hasCase, hasSkinOrSticker, possibleAftermarketBack, note };
}

export function mergeEnsembleObservations(
  primary: Features,
  secondary: Features,
): { merged: Features; disagreements: string[] } {
  const disagreements: string[] = [];

  const combinedOcr = [primary.ocrText, secondary.ocrText]
    .filter((s): s is string => Boolean(s && s.trim()))
    .filter((s, idx, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === idx)
    .join(" | ")
    .slice(0, 240) || null;
  const combinedCameraText = primary.cameraText ?? secondary.cameraText ?? null;
  const primaryCode = primary.detectedCode ?? extractCodesFromText(primary.ocrText)[0] ?? null;
  const secondaryCode = secondary.detectedCode ?? extractCodesFromText(secondary.ocrText)[0] ?? null;
  const combinedCodes = extractCodesFromText(
    `${primaryCode ?? ""} ${secondaryCode ?? ""} ${combinedOcr ?? ""}`,
  );
  let codeConsensus: Features["codeConsensus"] = undefined;
  let mergedDetectedCode: string | null = null;
  if (primaryCode && secondaryCode) {
    if (primaryCode === secondaryCode) {
      codeConsensus = "confirmed";
      mergedDetectedCode = primaryCode;
    } else {
      codeConsensus = "conflict";
      mergedDetectedCode = primaryCode;
      disagreements.push(`kode model terbaca berbeda (${primaryCode} vs ${secondaryCode})`);
    }
  } else if (primaryCode) {
    codeConsensus = "primary_only";
    mergedDetectedCode = primaryCode;
  } else if (secondaryCode) {
    codeConsensus = "secondary_only";
    mergedDetectedCode = secondaryCode;
  } else if (combinedCodes[0]) {
    codeConsensus = "primary_only";
    mergedDetectedCode = combinedCodes[0];
  }

  const fpA = hasBackFingerprint(primary.fingerprintPosition);
  const fpB = hasBackFingerprint(secondary.fingerprintPosition);
  let fingerprintPosition = primary.fingerprintPosition ?? secondary.fingerprintPosition;
  if (fpA !== null && fpB !== null && fpA !== fpB) {
    disagreements.push("sidik jari belakang belum sepakat antar-AI");
    // Leave undecided when the two Stage-1 models disagree so a single glare hallucination
    // cannot hard-veto the real model before Stage 2 verifies the photo directly.
    fingerprintPosition = null;
  }

  const textClues = extractCameraTextClues(`${combinedOcr ?? ""} ${combinedCameraText ?? ""}`);
  let cameraCount = primary.cameraCount ?? secondary.cameraCount;
  if (primary.cameraCount !== null && secondary.cameraCount !== null && primary.cameraCount !== secondary.cameraCount) {
    disagreements.push(`jumlah lensa (${primary.cameraCount} vs ${secondary.cameraCount})`);
    cameraCount = textClues.impliedLensCount ?? primary.cameraCount;
  } else if (cameraCount === null && textClues.impliedLensCount !== null) {
    cameraCount = textClues.impliedLensCount;
  }

  let portType = primary.portType ?? secondary.portType ?? null;
  if (primary.portType && secondary.portType && primary.portType !== secondary.portType) {
    disagreements.push(`jenis port (${primary.portType} vs ${secondary.portType})`);
    portType = primary.portType;
  }

  let frameEdge = primary.frameEdge ?? secondary.frameEdge ?? null;
  if (primary.frameEdge && secondary.frameEdge && primary.frameEdge !== secondary.frameEdge) {
    disagreements.push("tepi bodi belum sepakat");
    frameEdge = primary.frameEdge;
  }

  const cameraStyle = primary.cameraStyle ?? secondary.cameraStyle ?? null;
  if (primary.cameraStyle && secondary.cameraStyle && primary.cameraStyle !== secondary.cameraStyle) {
    disagreements.push(`gaya modul kamera (${primary.cameraStyle} vs ${secondary.cameraStyle})`);
  }

  if (primary.cameraLayout && secondary.cameraLayout && primary.cameraLayout !== secondary.cameraLayout) {
    disagreements.push(`susunan lensa (${primary.cameraLayout} vs ${secondary.cameraLayout})`);
  }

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

  const combinedMicroDetails = [primary.microDetails, secondary.microDetails]
    .filter((s): s is string => Boolean(s && s.trim()))
    .filter((s, idx, arr) => arr.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === idx)
    .join("; ")
    .slice(0, 220) || null;

  const merged: Features = {
    cameraVisible: primary.cameraVisible ?? secondary.cameraVisible ?? null,
    cameraCount,
    cameraLayout: primary.cameraLayout ?? secondary.cameraLayout,
    cameraShape: primary.cameraShape ?? secondary.cameraShape,
    cameraStyle,
    lensSizePattern: primary.lensSizePattern ?? secondary.lensSizePattern ?? null,
    cameraPosition: primary.cameraPosition ?? secondary.cameraPosition,
    cameraModuleWidthRatio: primary.cameraModuleWidthRatio ?? secondary.cameraModuleWidthRatio,
    flashPosition: primary.flashPosition ?? secondary.flashPosition,
    cameraText: combinedCameraText,
    fingerprintPosition,
    sideFingerprint: primary.sideFingerprint ?? secondary.sideFingerprint ?? null,
    portType,
    audioJack: primary.audioJack ?? secondary.audioJack ?? null,
    frameEdge,
    backFinish: primary.backFinish ?? secondary.backFinish ?? null,
    backColor: primary.backColor ?? secondary.backColor ?? null,
    backDesign: primary.backDesign ?? secondary.backDesign ?? null,
    microDetails: combinedMicroDetails,
    modifications: mergeModifications(primary.modifications, secondary.modifications),
    detectedBrand: primary.detectedBrand ?? secondary.detectedBrand,
    detectedCode: mergedDetectedCode,
    codeConsensus,
    secondaryDetectedCode: secondaryCode,
    detectedModelName: primary.detectedModelName ?? secondary.detectedModelName,
    ocrText: combinedOcr,
    visualReasoning: primary.visualReasoning ?? secondary.visualReasoning,
    freeModelGuesses: mergedFreeGuesses,
    rankedCandidates: primary.rankedCandidates.length ? primary.rankedCandidates : secondary.rankedCandidates,
  };

  return { merged, disagreements };
}

function imageRoleLabel(img: VisionImageInput): string {
  if (img.role === "camera_closeup") return "Foto tambahan: CLOSE-UP MODUL KAMERA (periksa ukuran lensa, tulisan MP, bentuk pulau):";
  if (img.role === "frame_ports") return "Foto tambahan: BINGKAI & PORT BAWAH/SAMPING (periksa USB-C vs Micro-USB, jack 3.5mm, sidik jari samping, tombol, speaker):";
  if (img.role === "reference_photo") return `FOTO REFERENSI DATABASE (${img.label ?? "kandidat"}): bandingkan bentuk modul kamera & punggung foto pelanggan dengan foto referensi ini:`;
  return "Foto utama: PUNGGUNG PENUH HP PELANGGAN:";
}

async function runSingleVisionModel(
  ai: AppEnv["Bindings"]["AI"],
  entry: VisionModelConfig,
  images: VisionImageInput[],
  systemPrompt: string,
  userPrompt: string,
  timeoutMs: number,
  gatewayId?: string,
): Promise<{ text: string; modelTag: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const contentParts: Record<string, unknown>[] = [{ type: "text", text: userPrompt }];
    for (const img of images) {
      if (images.length > 1) {
        contentParts.push({ type: "text", text: imageRoleLabel(img) });
      }
      contentParts.push({ type: "image_url", image_url: { url: img.dataUri } });
    }

    const payload: Record<string, unknown> = {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: contentParts },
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
    const aiCall = gatewayId
      ? ai.run(entry.id, payload as never, { gateway: { id: gatewayId } })
      : ai.run(entry.id, payload as never);
    const result = await Promise.race([
      aiCall,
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

function toAiGatewayPool(
  gatewayConfig?: AiGatewayPoolConfig | AiGatewayGeminiConfig | null,
): AiGatewayPoolConfig | null {
  if (!gatewayConfig || !gatewayConfig.gatewayId) return null;
  if ("providers" in gatewayConfig) return gatewayConfig;
  return {
    gatewayId: gatewayConfig.gatewayId,
    providers: [
      {
        provider: "google-ai-studio",
        format: "google-interactions",
        endpoint: "v1/interactions",
        aliases: gatewayConfig.aliases.length > 0 ? gatewayConfig.aliases : ["default"],
        models: GEMINI_VISION_MODELS.map((m) => m.model),
        timeoutMs: 12_000,
        jsonMode: true,
        highResolution: true,
        thinkingLevel: "minimal",
      },
    ],
  };
}

export async function runDualBrainStage1(
  ai: AppEnv["Bindings"]["AI"],
  images: VisionImageInput[],
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 24_000,
  geminiKeys: string[] = [],
  geminiFetch?: GeminiFetchFn,
  gatewayConfig?: AiGatewayPoolConfig | AiGatewayGeminiConfig | null,
): Promise<{ features: Features; modelTag: string; disagreements: string[]; modelsUsed: string[] }> {
  let geminiQuotaExhausted = false;
  const gatewayPool = toAiGatewayPool(gatewayConfig);
  const gatewayId = gatewayPool?.gatewayId;

  if (gatewayPool && typeof ai?.gateway === "function") {
    let primaryFeatures: Features | null = null;
    let primaryTag = listAiGatewayTargets(gatewayPool)[0]?.tag ?? "ai-gateway";

    try {
      const primaryRes = await runAiGatewayVisionWithFallback({
        ai,
        config: gatewayPool,
        images,
        systemPrompt,
        userPrompt,
        timeoutMs,
      });
      primaryFeatures = parseStage1Output(primaryRes.text);
      primaryTag = primaryRes.modelTag;
    } catch (err) {
      if (isQuotaExhaustedError(err)) geminiQuotaExhausted = true;
      console.warn(
        "[Logix AIGW] Stage-1 provider pool failed, falling back to Workers AI:",
        err instanceof Error ? err.message : String(err),
      );
    }

    if (primaryFeatures) {
      if (!shouldConsultSecondary(primaryFeatures)) {
        return {
          features: {
            ...primaryFeatures,
            codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
          },
          modelTag: primaryTag,
          disagreements: [],
          modelsUsed: [primaryTag],
        };
      }

      // Consult one distinct ready model across the configured gateway providers for second-opinion consensus.
      const excludeTags = new Set([primaryTag]);
      const hasDistinctTarget = listAiGatewayTargets(gatewayPool).some((t) => !excludeTags.has(t.tag));
      if (hasDistinctTarget) {
        try {
          const secondaryRes = await runAiGatewayVisionWithFallback({
            ai,
            config: { ...gatewayPool, routeModel: undefined },
            images,
            systemPrompt,
            userPrompt,
            timeoutMs: Math.min(timeoutMs, 10_000),
            excludeTags,
            maxTargets: 2,
          });
          const secondaryFeatures = parseStage1Output(secondaryRes.text);
          const { merged, disagreements } = mergeEnsembleObservations(primaryFeatures, secondaryFeatures);
          return {
            features: merged,
            modelTag: `${primaryTag}+${secondaryRes.modelTag}`,
            disagreements,
            modelsUsed: [primaryTag, secondaryRes.modelTag],
          };
        } catch (err) {
          console.warn(
            "[Logix AIGW] Stage-1 secondary skipped:",
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      return {
        features: {
          ...primaryFeatures,
          codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
        },
        modelTag: primaryTag,
        disagreements: [],
        modelsUsed: [primaryTag],
      };
    }
  } else if (geminiKeys.length > 0) {
    let primaryFeatures: Features | null = null;
    let primaryTag = GEMINI_VISION_MODELS[0].tag;

    try {
      const primaryRes = await runGeminiVisionWithFallback({
        keys: geminiKeys,
        models: GEMINI_VISION_MODELS,
        images,
        systemPrompt,
        userPrompt,
        timeoutMs,
        fetchImpl: geminiFetch,
      });
      primaryFeatures = parseStage1Output(primaryRes.text);
      primaryTag = primaryRes.modelTag;
    } catch (err) {
      if (isQuotaExhaustedError(err)) geminiQuotaExhausted = true;
      console.warn("[Logix Gemini] Stage-1 pool failed, falling back to Workers AI:", err instanceof Error ? err.message : String(err));
    }

    if (primaryFeatures) {
      if (!shouldConsultSecondary(primaryFeatures)) {
        return {
          features: {
            ...primaryFeatures,
            codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
          },
          modelTag: primaryTag,
          disagreements: [],
          modelsUsed: [primaryTag],
        };
      }

      const secondaryCandidate = GEMINI_VISION_MODELS.find(
        (m) => m.tag !== primaryTag && m.model.startsWith("gemini-") && !isGeminiModelCoolingDown(m.model),
      );
      if (secondaryCandidate) {
        try {
          const secondaryRes = await callGeminiVisionModel({
            keys: geminiKeys,
            modelConfig: secondaryCandidate,
            images,
            systemPrompt,
            userPrompt,
            timeoutMs: Math.min(timeoutMs, 10_000),
            fetchImpl: geminiFetch,
          });
          const secondaryFeatures = parseStage1Output(secondaryRes.text);
          const { merged, disagreements } = mergeEnsembleObservations(primaryFeatures, secondaryFeatures);
          return {
            features: merged,
            modelTag: `${primaryTag}+${secondaryRes.modelTag}`,
            disagreements,
            modelsUsed: [primaryTag, secondaryRes.modelTag],
          };
        } catch (err) {
          console.warn(
            `[Logix Gemini] Stage-1 secondary (${secondaryCandidate.tag}) skipped:`,
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      return {
        features: {
          ...primaryFeatures,
          codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
        },
        modelTag: primaryTag,
        disagreements: [],
        modelsUsed: [primaryTag],
      };
    }
  }

  const [primaryModel, secondaryModel] = PRIMARY_ENSEMBLE_MODELS;
  let primaryFeatures: Features | null = null;
  let primaryTag = primaryModel.tag;
  let lastError: unknown = null;

  try {
    const primaryRes = await runSingleVisionModel(ai, primaryModel, images, systemPrompt, userPrompt, timeoutMs, gatewayId);
    primaryFeatures = parseStage1Output(primaryRes.text);
    primaryTag = primaryRes.modelTag;
  } catch (err) {
    lastError = err;
    console.warn(
      `[Logix AI Skill] ${primaryModel.tag} failed:`,
      err instanceof Error ? err.message : String(err),
    );
    if (isQuotaExhaustedError(err)) throw err;
  }

  // Adaptive dual-brain: skip secondary model when primary already gave a clear, unobstructed, confident read.
  if (primaryFeatures && !shouldConsultSecondary(primaryFeatures)) {
    return {
      features: {
        ...primaryFeatures,
        codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
      },
      modelTag: primaryTag,
      disagreements: [],
      modelsUsed: [primaryTag],
    };
  }

  let secondaryFeatures: Features | null = null;
  let secondaryTag = secondaryModel?.tag ?? "";
  if (secondaryModel) {
    try {
      const secondaryRes = await runSingleVisionModel(ai, secondaryModel, images, systemPrompt, userPrompt, timeoutMs, gatewayId);
      secondaryFeatures = parseStage1Output(secondaryRes.text);
      secondaryTag = secondaryRes.modelTag;
    } catch (err) {
      lastError = err;
      console.warn(
        `[Logix AI Skill] ${secondaryModel.tag} failed:`,
        err instanceof Error ? err.message : String(err),
      );
      if (isQuotaExhaustedError(err) && !primaryFeatures) throw err;
    }
  }

  if (primaryFeatures && secondaryFeatures) {
    const { merged, disagreements } = mergeEnsembleObservations(primaryFeatures, secondaryFeatures);
    return {
      features: merged,
      modelTag: `${primaryTag}+${secondaryTag}`,
      disagreements,
      modelsUsed: [primaryTag, secondaryTag],
    };
  }
  if (primaryFeatures) {
    return {
      features: {
        ...primaryFeatures,
        codeConsensus: primaryFeatures.detectedCode ? "primary_only" : undefined,
      },
      modelTag: primaryTag,
      disagreements: [],
      modelsUsed: [primaryTag],
    };
  }
  if (secondaryFeatures) {
    return {
      features: {
        ...secondaryFeatures,
        codeConsensus: secondaryFeatures.detectedCode ? "secondary_only" : undefined,
      },
      modelTag: secondaryTag,
      disagreements: [],
      modelsUsed: [secondaryTag],
    };
  }

  for (const fallback of FALLBACK_VISION_MODELS) {
    try {
      const res = await runSingleVisionModel(ai, fallback, images, systemPrompt, userPrompt, timeoutMs, gatewayId);
      return {
        features: parseStage1Output(res.text),
        modelTag: res.modelTag,
        disagreements: [],
        modelsUsed: [res.modelTag],
      };
    } catch (err) {
      lastError = err;
      console.warn(`[Logix AI Skill] fallback ${fallback.tag} failed:`, err instanceof Error ? err.message : String(err));
      if (isQuotaExhaustedError(err)) throw err;
    }
  }
  if (geminiQuotaExhausted) {
    throw new GeminiPoolExhaustedError("GEMINI_AND_WORKERS_AI_QUOTA_EXHAUSTED", true);
  }
  throw lastError ?? new Error("ALL_VISION_MODELS_FAILED");
}

export async function runStage2Verifier(
  ai: AppEnv["Bindings"]["AI"],
  images: VisionImageInput[],
  systemPrompt: string,
  userPrompt: string,
  timeoutMs = 20_000,
  geminiKeys: string[] = [],
  geminiFetch?: GeminiFetchFn,
  gatewayConfig?: AiGatewayPoolConfig | AiGatewayGeminiConfig | null,
  options?: {
    excludeTags?: Set<string>;
    thinkingLevel?: "minimal" | "low" | "medium" | "high";
    maxTargets?: number;
  },
): Promise<{ text: string; modelTag: string }> {
  const gatewayPool = toAiGatewayPool(gatewayConfig);
  const gatewayId = gatewayPool?.gatewayId;
  const thinkingLevelOverride = options?.thinkingLevel ?? "medium";

  if (gatewayPool && typeof ai?.gateway === "function") {
    try {
      const res = await runAiGatewayVisionWithFallback({
        ai,
        config: options?.excludeTags?.size ? { ...gatewayPool, routeModel: undefined } : gatewayPool,
        images,
        systemPrompt,
        userPrompt,
        timeoutMs,
        thinkingLevelOverride,
        excludeTags: options?.excludeTags,
        maxTargets: options?.maxTargets,
      });
      return { text: res.text, modelTag: res.modelTag };
    } catch (err) {
      console.warn(
        "[Logix AIGW Verifier] pool failed, falling back to Workers AI:",
        err instanceof Error ? err.message : String(err),
      );
      if (options?.excludeTags?.size) {
        throw err;
      }
    }
  } else if (geminiKeys.length > 0) {
    try {
      const models = options?.excludeTags?.size
        ? GEMINI_VISION_MODELS.filter((m) => !options.excludeTags!.has(m.tag))
        : GEMINI_VISION_MODELS;
      if (models.length === 0) throw new Error("NO_SECONDARY_GEMINI_VERIFIER");
      const res = await runGeminiVisionWithFallback({
        keys: geminiKeys,
        models,
        images,
        systemPrompt,
        userPrompt,
        timeoutMs,
        fetchImpl: geminiFetch,
      });
      return { text: res.text, modelTag: res.modelTag };
    } catch (err) {
      console.warn(
        "[Logix Gemini Verifier] pool failed, falling back to Workers AI:",
        err instanceof Error ? err.message : String(err),
      );
      if (options?.excludeTags?.size) {
        throw err;
      }
    }
  }

  const order = [...PRIMARY_ENSEMBLE_MODELS, ...FALLBACK_VISION_MODELS];
  let lastError: unknown = null;
  for (const entry of order) {
    try {
      return await runSingleVisionModel(ai, entry, images, systemPrompt, userPrompt, timeoutMs, gatewayId);
    } catch (err) {
      lastError = err;
      console.warn(`[Logix AI Verifier] ${entry.tag} failed:`, err instanceof Error ? err.message : String(err));
      if (isQuotaExhaustedError(err)) throw err;
    }
  }
  throw lastError ?? new Error("ALL_VERIFIER_MODELS_FAILED");
}
