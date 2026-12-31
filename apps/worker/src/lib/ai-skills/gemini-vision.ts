import type { Bindings } from "../../types";

export type GeminiImagePart = {
  role: "full_back" | "camera_closeup" | "frame_ports" | "reference_photo";
  dataUri: string;
  label?: string;
};

export type GeminiModelConfig = {
  model: string;
  tag: string;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  jsonMode: boolean;
  highResolution: boolean;
  timeoutMs?: number;
};

export const GEMINI_VISION_MODELS: GeminiModelConfig[] = [
  {
    model: "gemini-helium",
    tag: "gemini-helium",
    thinkingLevel: "minimal",
    jsonMode: true,
    highResolution: true,
    timeoutMs: 10_000,
  },
  {
    model: "gemini-3.5-flash-lite",
    tag: "gemini-3.5-flash-lite",
    thinkingLevel: "minimal",
    jsonMode: true,
    highResolution: true,
    timeoutMs: 12_000,
  },
  {
    model: "gemini-3.1-flash-lite",
    tag: "gemini-3.1-flash-lite",
    thinkingLevel: "minimal",
    jsonMode: true,
    highResolution: true,
    timeoutMs: 12_000,
  },
  {
    model: "gemma-4-26b-a4b-it",
    tag: "gemma-4-26b-gemini",
    jsonMode: false,
    highResolution: false,
    timeoutMs: 12_000,
  },
];

export const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1/interactions";
const GEMINI_API_REVISION = "2026-05-20";
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 60_000;
const INVALID_KEY_COOLDOWN_MS = 10 * 60_000;
const MODEL_OUTAGE_COOLDOWN_MS = 90_000;

let roundRobinCursor = 0;
const keyCooldownUntil = new Map<string, number>();
const modelCooldownUntil = new Map<string, number>();

export function resetGeminiKeyPoolState() {
  roundRobinCursor = 0;
  keyCooldownUntil.clear();
  modelCooldownUntil.clear();
}

export function isGeminiModelCoolingDown(model: string, nowMs = Date.now()): boolean {
  return (modelCooldownUntil.get(model) ?? 0) > nowMs;
}

export function collectGeminiKeys(env: Partial<Bindings> | Record<string, unknown>): string[] {
  const rec = env as Record<string, unknown>;
  const raw: string[] = [];

  const pushMaybe = (value: unknown) => {
    if (typeof value !== "string") return;
    for (const part of value.split(/[\r\n,;]+/)) {
      const trimmed = part.trim();
      if (trimmed.length >= 10) raw.push(trimmed);
    }
  };

  pushMaybe(rec.GEMINI_KEYS);
  pushMaybe(rec.GEMINI_API_KEY);
  pushMaybe(rec.GEMINI_KEY);

  const numberedNames = Object.keys(rec)
    .filter((name) => /^GEMINI_(?:API_)?KEY_?\d+$/i.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/(\d+)$/)?.[1] ?? 0);
      const numB = Number(b.match(/(\d+)$/)?.[1] ?? 0);
      return numA !== numB ? numA - numB : a.localeCompare(b);
    });

  for (const name of numberedNames) {
    pushMaybe(rec[name]);
  }

  return [...new Set(raw)];
}

export function parseDataUri(dataUri: string): { mimeType: string; base64: string } {
  const match = dataUri.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (match) {
    return { mimeType: match[1].trim().toLowerCase(), base64: match[2].trim() };
  }
  return { mimeType: "image/jpeg", base64: dataUri.trim() };
}

export function extractGeminiInteractionText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const obj = payload as Record<string, unknown>;
  if (typeof obj.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text.trim();
  }

  const steps = Array.isArray(obj.steps) ? (obj.steps as Record<string, unknown>[]) : [];
  const modelTextParts: string[] = [];
  for (const step of steps) {
    if (step.type !== "model_output") continue;
    const content = Array.isArray(step.content) ? (step.content as Record<string, unknown>[]) : [];
    for (const part of content) {
      if (part.type === "text" && typeof part.text === "string" && part.text.trim()) {
        modelTextParts.push(part.text);
      }
    }
  }
  if (modelTextParts.length > 0) return modelTextParts.join("\n").trim();

  const outputs = Array.isArray(obj.outputs) ? (obj.outputs as Record<string, unknown>[]) : [];
  const outputTextParts: string[] = [];
  for (const item of outputs) {
    if (item.type === "text" && typeof item.text === "string" && item.text.trim()) {
      outputTextParts.push(item.text);
    }
  }
  return outputTextParts.join("\n").trim();
}

function geminiRoleLabel(img: GeminiImagePart): string {
  if (img.role === "camera_closeup") {
    return "Foto tambahan: CLOSE-UP MODUL KAMERA (periksa ukuran lensa, tulisan MP, bentuk pulau):";
  }
  if (img.role === "frame_ports") {
    return "Foto tambahan: BINGKAI & PORT BAWAH/SAMPING (periksa USB-C vs Micro-USB, jack 3.5mm, sidik jari samping, tombol, speaker):";
  }
  if (img.role === "reference_photo") {
    return `FOTO REFERENSI DATABASE (${img.label ?? "kandidat"}): bandingkan bentuk modul kamera & punggung foto pelanggan dengan foto referensi ini:`;
  }
  return "Foto utama: PUNGGUNG PENUH HP PELANGGAN:";
}

function parseRetryAfterMs(headerValue: string | null): number {
  if (!headerValue) return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(120_000, Math.max(15_000, Math.round(seconds * 1000)));
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

function cooldownUntilFor(key: string, model: string): number {
  const globalCooldown = keyCooldownUntil.get(`${key}::*`) ?? 0;
  const modelCooldown = keyCooldownUntil.get(`${key}::${model}`) ?? 0;
  return Math.max(globalCooldown, modelCooldown);
}

function orderKeysForAttempt(keys: string[], model: string, nowMs: number): { key: string; slot: number }[] {
  if (keys.length === 0) return [];
  const start = roundRobinCursor % keys.length;
  roundRobinCursor = (roundRobinCursor + 1) % keys.length;

  const rotated: { key: string; slot: number; cooldownUntil: number }[] = [];
  for (let i = 0; i < keys.length; i++) {
    const idx = (start + i) % keys.length;
    const key = keys[idx];
    rotated.push({ key, slot: idx + 1, cooldownUntil: cooldownUntilFor(key, model) });
  }

  const ready = rotated.filter((item) => item.cooldownUntil <= nowMs);
  if (ready.length > 0) return ready.map(({ key, slot }) => ({ key, slot }));

  // If every key is currently cooling down for this model, try the earliest-expiring one once before falling back.
  rotated.sort((a, b) => a.cooldownUntil - b.cooldownUntil);
  return [{ key: rotated[0].key, slot: rotated[0].slot }];
}

export class GeminiPoolExhaustedError extends Error {
  readonly quotaExhausted: boolean;
  constructor(message: string, quotaExhausted: boolean) {
    super(message);
    this.name = "GeminiPoolExhaustedError";
    this.quotaExhausted = quotaExhausted;
  }
}

export type GeminiFetchFn = typeof fetch;

export async function callGeminiVisionModel(options: {
  keys: string[];
  modelConfig: GeminiModelConfig;
  images: GeminiImagePart[];
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  fetchImpl?: GeminiFetchFn;
}): Promise<{ text: string; modelTag: string; keySlot: number }> {
  const { keys, modelConfig, images, systemPrompt, userPrompt, timeoutMs, fetchImpl = fetch } = options;
  if (keys.length === 0) {
    throw new GeminiPoolExhaustedError("NO_GEMINI_KEYS", false);
  }

  const inputBlocks: Record<string, unknown>[] = [{ type: "text", text: userPrompt }];
  for (const img of images) {
    if (images.length > 1) {
      inputBlocks.push({ type: "text", text: geminiRoleLabel(img) });
    }
    const { mimeType, base64 } = parseDataUri(img.dataUri);
    inputBlocks.push({
      type: "image",
      data: base64,
      mime_type: mimeType,
      ...(modelConfig.highResolution ? { resolution: "high" } : {}),
    });
  }

  const requestBody: Record<string, unknown> = {
    model: modelConfig.model,
    store: false,
    system_instruction: systemPrompt,
    input: inputBlocks,
  };
  if (modelConfig.jsonMode) {
    requestBody.response_format = {
      type: "text",
      mime_type: "application/json",
    };
  }
  if (modelConfig.thinkingLevel) {
    requestBody.generation_config = {
      thinking_level: modelConfig.thinkingLevel,
    };
  }

  const effectiveTimeoutMs = Math.min(timeoutMs, modelConfig.timeoutMs ?? timeoutMs);
  const serializedBody = JSON.stringify(requestBody);
  const candidates = orderKeysForAttempt(keys, modelConfig.model, Date.now());
  let sawQuotaError = false;
  let lastError = "GEMINI_REQUEST_FAILED";

  for (const { key, slot } of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
    try {
      const response = await fetchImpl(GEMINI_INTERACTIONS_URL, {
        method: "POST",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
          "Api-Revision": GEMINI_API_REVISION,
        },
        body: serializedBody,
        signal: controller.signal,
      });

      const responseText = await response.text();
      if (response.ok) {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(responseText);
        } catch {
          parsed = null;
        }
        const text = extractGeminiInteractionText(parsed);
        if (text && text.includes("{")) {
          modelCooldownUntil.delete(modelConfig.model);
          return { text, modelTag: modelConfig.tag, keySlot: slot };
        }
        lastError = `EMPTY_JSON_${modelConfig.tag}`;
        console.warn(`[Logix Gemini] ${modelConfig.tag} key#${slot}/${keys.length} returned empty JSON`);
        break;
      }

      const lowerBody = responseText.toLowerCase();
      const status = response.status;
      lastError = `GEMINI_HTTP_${status}_${modelConfig.tag}`;

      // Rotate immediately to the next Gemini key on per-key rate limits or quota exhaustion.
      if (status === 429 || lowerBody.includes("resource_exhausted") || lowerBody.includes("quota")) {
        sawQuotaError = true;
        const cooldownMs = parseRetryAfterMs(response.headers.get("retry-after"));
        keyCooldownUntil.set(`${key}::${modelConfig.model}`, Date.now() + cooldownMs);
        console.warn(
          `[Logix Gemini] ${modelConfig.tag} key#${slot}/${keys.length} rate-limited (${status}); rotating key`,
        );
        continue;
      }

      // Cool down invalid or suspended keys globally before rotating.
      if (status === 401 || status === 403 || lowerBody.includes("api_key_invalid")) {
        keyCooldownUntil.set(`${key}::*`, Date.now() + INVALID_KEY_COOLDOWN_MS);
        console.warn(
          `[Logix Gemini] ${modelConfig.tag} key#${slot}/${keys.length} auth rejected (${status}); rotating key`,
        );
        continue;
      }

      // Fail over to the next model on unavailable endpoints (404) or upstream overload (5xx).
      if (status === 404) {
        modelCooldownUntil.set(modelConfig.model, Date.now() + INVALID_KEY_COOLDOWN_MS);
      } else if (status >= 500) {
        modelCooldownUntil.set(modelConfig.model, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
      }
      console.warn(
        `[Logix Gemini] ${modelConfig.tag} key#${slot}/${keys.length} model error (${status}); switching model`,
      );
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = msg.includes("abort");
      lastError = isTimeout ? `GEMINI_TIMEOUT_${modelConfig.tag}` : msg;
      if (isTimeout) {
        modelCooldownUntil.set(modelConfig.model, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
      }
      console.warn(`[Logix Gemini] ${modelConfig.tag} key#${slot}/${keys.length} failed (${lastError}); switching model`);
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new GeminiPoolExhaustedError(lastError, sawQuotaError);
}

export async function runGeminiVisionWithFallback(options: {
  keys: string[];
  models?: GeminiModelConfig[];
  images: GeminiImagePart[];
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  fetchImpl?: GeminiFetchFn;
}): Promise<{ text: string; modelTag: string; keySlot: number }> {
  const allModels = options.models ?? GEMINI_VISION_MODELS;
  const nowMs = Date.now();
  const readyModels = allModels.filter((m) => (modelCooldownUntil.get(m.model) ?? 0) <= nowMs);
  const cooledModels = allModels.filter((m) => (modelCooldownUntil.get(m.model) ?? 0) > nowMs);
  const orderedModels = readyModels.length > 0 ? [...readyModels, ...cooledModels.slice(0, 1)] : allModels;

  let sawQuota = false;
  let lastErr: unknown = null;

  for (const modelConfig of orderedModels) {
    try {
      return await callGeminiVisionModel({
        keys: options.keys,
        modelConfig,
        images: options.images,
        systemPrompt: options.systemPrompt,
        userPrompt: options.userPrompt,
        timeoutMs: options.timeoutMs,
        fetchImpl: options.fetchImpl,
      });
    } catch (err) {
      lastErr = err;
      if (err instanceof GeminiPoolExhaustedError && err.quotaExhausted) {
        sawQuota = true;
      }
    }
  }

  if (lastErr instanceof GeminiPoolExhaustedError) {
    throw new GeminiPoolExhaustedError(lastErr.message, sawQuota || lastErr.quotaExhausted);
  }
  throw new GeminiPoolExhaustedError(
    lastErr instanceof Error ? lastErr.message : "ALL_GEMINI_MODELS_FAILED",
    sawQuota,
  );
}
