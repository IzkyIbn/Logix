import type { AppEnv, Bindings } from "../../types";
import {
  GEMINI_VISION_MODELS,
  GeminiPoolExhaustedError,
  extractGeminiInteractionText,
  parseDataUri,
  type GeminiImagePart,
} from "./gemini-vision";

export type AiGatewayFormat =
  | "google-interactions"
  | "google-generate-content"
  | "openai-chat"
  | "anthropic-messages";

export type AiGatewayProviderEntry = {
  provider: string;
  format: AiGatewayFormat;
  endpoint: string;
  aliases: string[];
  models: string[];
  timeoutMs: number;
  jsonMode: boolean;
  highResolution: boolean;
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  extraBody?: Record<string, unknown>;
};

export type AiGatewayPoolConfig = {
  gatewayId: string;
  gatewayToken?: string;
  routeModel?: string;
  providers: AiGatewayProviderEntry[];
};

export type AiGatewayVisionTarget = {
  provider: AiGatewayProviderEntry;
  model: string;
  tag: string;
};

const GEMINI_API_REVISION = "2026-05-20";
const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_TIMEOUT_MS = 14_000;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 60_000;
const INVALID_CREDENTIAL_COOLDOWN_MS = 10 * 60_000;
const TRANSIENT_SERVER_COOLDOWN_MS = 12_000;
const MODEL_OUTAGE_COOLDOWN_MS = 90_000;

const roundRobinByProvider = new Map<string, number>();
const aliasCooldownUntil = new Map<string, number>();
const targetCooldownUntil = new Map<string, number>();

export function resetAiGatewayPoolState() {
  roundRobinByProvider.clear();
  aliasCooldownUntil.clear();
  targetCooldownUntil.clear();
}

export function isAiGatewayTargetCoolingDown(providerSlug: string, model: string, nowMs = Date.now()): boolean {
  return (targetCooldownUntil.get(`${providerSlug}::${model}`) ?? 0) > nowMs;
}

function inferFormat(provider: string, rawFormat?: unknown): AiGatewayFormat {
  const f = typeof rawFormat === "string" ? rawFormat.trim().toLowerCase() : "";
  if (f === "google-interactions" || f === "google-generate-content" || f === "openai-chat" || f === "anthropic-messages") {
    return f;
  }
  const p = provider.toLowerCase();
  if (p === "google-ai-studio") return "google-interactions";
  if (p === "anthropic") return "anthropic-messages";
  return "openai-chat";
}

function inferEndpoint(provider: string, format: AiGatewayFormat, rawEndpoint?: unknown): string {
  if (typeof rawEndpoint === "string" && rawEndpoint.trim()) {
    return rawEndpoint.trim().replace(/^\/+/, "");
  }
  if (format === "google-interactions") return "v1/interactions";
  if (format === "google-generate-content") return "v1beta/models/{model}:generateContent";
  if (format === "anthropic-messages") return "v1/messages";
  const p = provider.toLowerCase();
  if (p === "grok") return "v1/chat/completions";
  if (p === "groq") return "openai/v1/chat/completions";
  return "chat/completions";
}

function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return [...new Set(value.map((v) => String(v ?? "").trim()).filter(Boolean))];
  }
  if (typeof value === "string") {
    return [...new Set(value.split(/[\r\n,;]+/).map((v) => v.trim()).filter(Boolean))];
  }
  return [];
}

function normalizeProviderEntry(raw: unknown): AiGatewayProviderEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const provider = typeof obj.provider === "string" ? obj.provider.trim() : "";
  if (!provider) return null;

  const format = inferFormat(provider, obj.format);
  const endpoint = inferEndpoint(provider, format, obj.endpoint);
  const parsedAliases = parseStringList(obj.aliases);
  const aliases = parsedAliases.length > 0 ? parsedAliases : ["default"];

  let models = parseStringList(obj.models);
  if (models.length === 0 && provider === "google-ai-studio") {
    models = GEMINI_VISION_MODELS.map((m) => m.model);
  }
  if (models.length === 0) return null;

  const timeoutRaw = Number(obj.timeoutMs);
  const timeoutMs = Number.isFinite(timeoutRaw)
    ? Math.max(4_000, Math.min(30_000, Math.round(timeoutRaw)))
    : DEFAULT_TIMEOUT_MS;

  const defaultJsonMode = format === "google-interactions" || format === "google-generate-content";
  const jsonMode = typeof obj.jsonMode === "boolean" ? obj.jsonMode : defaultJsonMode;
  const highResolution =
    typeof obj.highResolution === "boolean" ? obj.highResolution : format === "google-interactions";

  const thinkingRaw = typeof obj.thinkingLevel === "string" ? obj.thinkingLevel.trim().toLowerCase() : "";
  const thinkingLevel =
    thinkingRaw === "minimal" || thinkingRaw === "low" || thinkingRaw === "medium" || thinkingRaw === "high"
      ? thinkingRaw
      : format === "google-interactions"
        ? "minimal"
        : undefined;

  const extraBody =
    obj.extraBody && typeof obj.extraBody === "object" && !Array.isArray(obj.extraBody)
      ? (obj.extraBody as Record<string, unknown>)
      : undefined;

  return {
    provider,
    format,
    endpoint,
    aliases,
    models,
    timeoutMs,
    jsonMode,
    highResolution,
    thinkingLevel,
    ...(extraBody ? { extraBody } : {}),
  };
}

export function collectAiGatewayPoolConfig(env: Partial<Bindings> | Record<string, unknown>): AiGatewayPoolConfig | null {
  const rec = env as Record<string, unknown>;
  const gatewayId = typeof rec.AI_GATEWAY_ID === "string" ? rec.AI_GATEWAY_ID.trim() : "";
  if (!gatewayId) return null;

  const tokenRaw = typeof rec.AI_GATEWAY_TOKEN === "string" ? rec.AI_GATEWAY_TOKEN.trim() : "";
  const gatewayToken = tokenRaw || undefined;
  const routeRaw = typeof rec.AI_GATEWAY_ROUTE === "string" ? rec.AI_GATEWAY_ROUTE.trim() : "";
  const routeModel = routeRaw || undefined;

  const providers: AiGatewayProviderEntry[] = [];
  const rawProviders = rec.AI_GATEWAY_PROVIDERS;

  let parsedList: unknown[] | null = null;
  if (Array.isArray(rawProviders)) {
    parsedList = rawProviders;
  } else if (typeof rawProviders === "string" && rawProviders.trim()) {
    try {
      const parsed = JSON.parse(rawProviders);
      if (Array.isArray(parsed)) parsedList = parsed;
    } catch {
      console.warn("[Logix AI Gateway] Invalid JSON in AI_GATEWAY_PROVIDERS; falling back to default aliases");
    }
  }

  if (parsedList) {
    for (const item of parsedList) {
      const entry = normalizeProviderEntry(item);
      if (entry) providers.push(entry);
    }
  }

  // Keep compatibility with AI_GATEWAY_GEMINI_ALIASES when AI_GATEWAY_PROVIDERS is omitted.
  if (providers.length === 0 && !routeModel) {
    const geminiAliases = parseStringList(rec.AI_GATEWAY_GEMINI_ALIASES);
    providers.push({
      provider: "google-ai-studio",
      format: "google-interactions",
      endpoint: "v1/interactions",
      aliases: geminiAliases.length > 0 ? geminiAliases : ["default"],
      models: GEMINI_VISION_MODELS.map((m) => m.model),
      timeoutMs: 12_000,
      jsonMode: true,
      highResolution: true,
      thinkingLevel: "minimal",
    });
  }

  return { gatewayId, gatewayToken, routeModel, providers };
}

function roleLabel(img: GeminiImagePart): string {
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

function shortModelTag(provider: string, model: string): string {
  if (provider === "google-ai-studio") {
    return model === "gemma-4-26b-a4b-it" ? "gemma-4-26b-gemini" : model;
  }
  const cleanProvider = provider.replace(/^custom-/, "");
  const cleanModel = model.includes("/") ? model.split("/").pop() ?? model : model;
  return `${cleanProvider}/${cleanModel}`;
}

function buildInteractionsBody(
  entry: AiGatewayProviderEntry,
  model: string,
  images: GeminiImagePart[],
  systemPrompt: string,
  userPrompt: string,
): Record<string, unknown> {
  const isGemma = model.toLowerCase().startsWith("gemma-");
  const inputBlocks: Record<string, unknown>[] = [{ type: "text", text: userPrompt }];
  for (const img of images) {
    if (images.length > 1) {
      inputBlocks.push({ type: "text", text: roleLabel(img) });
    }
    const { mimeType, base64 } = parseDataUri(img.dataUri);
    inputBlocks.push({
      type: "image",
      data: base64,
      mime_type: mimeType,
      ...(entry.highResolution && !isGemma ? { resolution: "high" } : {}),
    });
  }

  const body: Record<string, unknown> = {
    model,
    store: false,
    system_instruction: systemPrompt,
    input: inputBlocks,
  };
  if (entry.jsonMode && !isGemma) {
    body.response_format = { type: "text", mime_type: "application/json" };
  }
  if (entry.thinkingLevel && !isGemma) {
    body.generation_config = { thinking_level: entry.thinkingLevel };
  }
  return body;
}

function buildGenerateContentBody(
  entry: AiGatewayProviderEntry,
  model: string,
  images: GeminiImagePart[],
  systemPrompt: string,
  userPrompt: string,
): Record<string, unknown> {
  const isGemma = model.toLowerCase().startsWith("gemma-");
  const parts: Record<string, unknown>[] = [
    { text: isGemma ? `${systemPrompt}\n\n${userPrompt}` : userPrompt },
  ];
  for (const img of images) {
    if (images.length > 1) parts.push({ text: roleLabel(img) });
    const { mimeType, base64 } = parseDataUri(img.dataUri);
    parts.push({ inlineData: { mimeType, data: base64 } });
  }
  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.1,
      ...(entry.jsonMode && !isGemma ? { responseMimeType: "application/json" } : {}),
    },
  };
  if (!isGemma) {
    body.systemInstruction = { parts: [{ text: systemPrompt }] };
  }
  return body;
}

export function buildOpenAiVisionBody(
  model: string | undefined,
  images: GeminiImagePart[],
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean,
): Record<string, unknown> {
  const contentParts: Record<string, unknown>[] = [{ type: "text", text: userPrompt }];
  for (const img of images) {
    if (images.length > 1) {
      contentParts.push({ type: "text", text: roleLabel(img) });
    }
    contentParts.push({ type: "image_url", image_url: { url: img.dataUri } });
  }
  const body: Record<string, unknown> = {
    ...(model ? { model } : {}),
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: contentParts },
    ],
    max_tokens: 950,
    temperature: 0.1,
    stream: false,
  };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }
  return body;
}

function buildAnthropicBody(
  model: string,
  images: GeminiImagePart[],
  systemPrompt: string,
  userPrompt: string,
): Record<string, unknown> {
  const content: Record<string, unknown>[] = [{ type: "text", text: userPrompt }];
  for (const img of images) {
    if (images.length > 1) content.push({ type: "text", text: roleLabel(img) });
    const { mimeType, base64 } = parseDataUri(img.dataUri);
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: mimeType,
        data: base64,
      },
    });
  }
  return {
    model,
    max_tokens: 950,
    temperature: 0.1,
    system: systemPrompt,
    messages: [{ role: "user", content }],
  };
}

function stripThinkTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function extractGatewayResponseText(payload: unknown, format: AiGatewayFormat): string {
  if (!payload || typeof payload !== "object") return "";
  if (format === "google-interactions" || format === "google-generate-content") {
    return stripThinkTags(extractGeminiInteractionText(payload));
  }

  const obj = payload as Record<string, unknown>;
  if (format === "anthropic-messages") {
    const blocks = Array.isArray(obj.content) ? (obj.content as Record<string, unknown>[]) : [];
    const parts = blocks
      .filter((b) => b.type === "text" && typeof b.text === "string" && b.text.trim())
      .map((b) => String(b.text));
    return stripThinkTags(parts.join("\n").trim());
  }

  // OpenAI-compatible chat completions (Z.AI, NVIDIA NIM, OpenAI, OpenRouter, Groq, Grok, Mistral, etc.).
  const choices = Array.isArray(obj.choices) ? (obj.choices as Record<string, unknown>[]) : [];
  const msg = (choices[0]?.message ?? null) as Record<string, unknown> | null;
  if (msg) {
    const content = msg.content;
    if (typeof content === "string" && content.trim()) {
      const cleaned = stripThinkTags(content);
      if (cleaned.includes("{")) return cleaned;
    }
    if (Array.isArray(content)) {
      const joined = content
        .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text?: unknown }).text ?? "") : ""))
        .join("\n")
        .trim();
      const cleaned = stripThinkTags(joined);
      if (cleaned.includes("{")) return cleaned;
    }
    if (typeof msg.reasoning_content === "string" && msg.reasoning_content.includes("{")) {
      return stripThinkTags(msg.reasoning_content);
    }
  }
  if (typeof obj.response === "string" && obj.response.includes("{")) {
    return stripThinkTags(obj.response);
  }
  return stripThinkTags(extractGeminiInteractionText(payload));
}

function parseRetryAfterMs(headerValue: string | null): number {
  if (!headerValue) return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(120_000, Math.max(15_000, Math.round(seconds * 1000)));
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

function aliasCooldownFor(gatewayId: string, provider: string, alias: string, model: string): number {
  const base = `${gatewayId}:${provider}:${alias}`;
  return Math.max(aliasCooldownUntil.get(`${base}::*`) ?? 0, aliasCooldownUntil.get(`${base}::${model}`) ?? 0);
}

function orderAliasesForAttempt(
  gatewayId: string,
  provider: string,
  aliases: string[],
  model: string,
  nowMs: number,
): { alias: string; slot: number }[] {
  if (aliases.length === 0) return [];
  const cursorKey = `${gatewayId}:${provider}`;
  const start = (roundRobinByProvider.get(cursorKey) ?? 0) % aliases.length;
  roundRobinByProvider.set(cursorKey, (start + 1) % aliases.length);

  const rotated: { alias: string; slot: number; cooldownUntil: number }[] = [];
  for (let i = 0; i < aliases.length; i++) {
    const idx = (start + i) % aliases.length;
    const alias = aliases[idx];
    rotated.push({
      alias,
      slot: idx + 1,
      cooldownUntil: aliasCooldownFor(gatewayId, provider, alias, model),
    });
  }

  const ready = rotated.filter((item) => item.cooldownUntil <= nowMs);
  if (ready.length > 0) return ready.map(({ alias, slot }) => ({ alias, slot }));

  rotated.sort((a, b) => a.cooldownUntil - b.cooldownUntil);
  return [{ alias: rotated[0].alias, slot: rotated[0].slot }];
}

export function listAiGatewayTargets(config: AiGatewayPoolConfig): AiGatewayVisionTarget[] {
  const targets: AiGatewayVisionTarget[] = [];
  for (const provider of config.providers) {
    for (const model of provider.models) {
      targets.push({
        provider,
        model,
        tag: shortModelTag(provider.provider, model),
      });
    }
  }
  return targets;
}

export async function callAiGatewayVisionTarget(options: {
  ai: AppEnv["Bindings"]["AI"];
  gatewayId: string;
  gatewayToken?: string;
  target: AiGatewayVisionTarget;
  images: GeminiImagePart[];
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  thinkingLevelOverride?: "minimal" | "low" | "medium" | "high";
  fetchImpl?: typeof fetch;
}): Promise<{ text: string; modelTag: string; provider: string; alias: string; slot: number }> {
  const {
    ai,
    gatewayId,
    gatewayToken,
    target,
    images,
    systemPrompt,
    userPrompt,
    timeoutMs,
    thinkingLevelOverride,
    fetchImpl = fetch,
  } = options;
  const { provider: entry, model, tag } = target;
  const effectiveEntry = thinkingLevelOverride
    ? { ...entry, thinkingLevel: thinkingLevelOverride }
    : entry;

  if (typeof ai?.gateway !== "function") {
    throw new GeminiPoolExhaustedError("AI_GATEWAY_BINDING_UNAVAILABLE", false);
  }

  const endpoint = entry.endpoint.replace("{model}", encodeURIComponent(model));
  const effectiveTimeoutMs = Math.min(timeoutMs, entry.timeoutMs);
  const attempts = orderAliasesForAttempt(gatewayId, entry.provider, entry.aliases, model, Date.now());
  let sawQuota = false;
  let transient5xxRetries = 0;
  let lastError = `AIGW_FAILED_${tag}`;
  let useJsonMode = entry.jsonMode;
  const useDirectProviderHttp = Boolean(gatewayToken && entry.provider.startsWith("custom-"));

  for (const { alias, slot } of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
    const label = `${entry.provider}:${alias}#${slot}/${entry.aliases.length}`;

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "cf-aig-no-wholesale": "true",
      };
      if (entry.format === "google-interactions") {
        headers["Api-Revision"] = GEMINI_API_REVISION;
      } else if (entry.format === "anthropic-messages") {
        headers["anthropic-version"] = ANTHROPIC_VERSION;
      }
      // Omit provider authorization headers so AI Gateway injects the stored BYOK secret for this alias.
      if (alias !== "default") {
        headers["cf-aig-byok-alias"] = alias;
      }

      const buildBody = (jsonModeFlag: boolean) => {
        let base: Record<string, unknown>;
        if (entry.format === "google-interactions") {
          base = buildInteractionsBody(effectiveEntry, model, images, systemPrompt, userPrompt);
        } else if (entry.format === "google-generate-content") {
          base = buildGenerateContentBody(effectiveEntry, model, images, systemPrompt, userPrompt);
        } else if (entry.format === "anthropic-messages") {
          base = buildAnthropicBody(model, images, systemPrompt, userPrompt);
        } else {
          base = buildOpenAiVisionBody(model, images, systemPrompt, userPrompt, jsonModeFlag);
        }
        return entry.extraBody ? { ...base, ...entry.extraBody } : base;
      };

      const dispatch = async (jsonModeFlag: boolean): Promise<Response> => {
        const queryBody = buildBody(jsonModeFlag);
        if (useDirectProviderHttp && typeof ai.gateway(gatewayId).getUrl === "function") {
          const providerBase = (await ai.gateway(gatewayId).getUrl(entry.provider)).replace(/\/+$/, "");
          return fetchImpl(`${providerBase}/${endpoint}`, {
            method: "POST",
            headers: {
              ...headers,
              "cf-aig-authorization": `Bearer ${gatewayToken}`,
            },
            body: JSON.stringify(queryBody),
            signal: controller.signal,
          });
        }
        return ai.gateway(gatewayId).run(
          {
            provider: entry.provider,
            endpoint,
            headers,
            query: queryBody,
          },
          { signal: controller.signal },
        );
      };

      let response = await dispatch(useJsonMode);

      let responseText = await response.text();
      if (
        !response.ok &&
        response.status === 400 &&
        entry.format === "openai-chat" &&
        useJsonMode &&
        responseText.toLowerCase().includes("response_format")
      ) {
        useJsonMode = false;
        response = await dispatch(false);
        responseText = await response.text();
      }

      if (response.ok) {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(responseText);
        } catch {
          parsed = null;
        }
        const text = extractGatewayResponseText(parsed, entry.format);
        if (text && text.includes("{")) {
          targetCooldownUntil.delete(`${entry.provider}::${model}`);
          return { text, modelTag: tag, provider: entry.provider, alias, slot };
        }
        lastError = `EMPTY_JSON_${tag}`;
        console.warn(`[Logix AIGW] ${tag} ${label} returned empty JSON`);
        break;
      }

      const lowerBody = responseText.toLowerCase();
      const status = response.status;
      lastError = `AIGW_HTTP_${status}_${tag}`;
      const aliasKeyBase = `${gatewayId}:${entry.provider}:${alias}`;

      if (
        status === 429 ||
        lowerBody.includes("resource_exhausted") ||
        lowerBody.includes("rate_limit") ||
        lowerBody.includes("rate limit") ||
        lowerBody.includes("quota") ||
        lowerBody.includes("insufficient balance") ||
        lowerBody.includes("balance")
      ) {
        sawQuota = true;
        const cooldownMs = parseRetryAfterMs(response.headers.get("retry-after"));
        aliasCooldownUntil.set(`${aliasKeyBase}::${model}`, Date.now() + cooldownMs);
        console.warn(`[Logix AIGW] ${tag} ${label} rate-limited/quota (${status}); rotating alias`);
        continue;
      }

      const isMissingByok =
        status === 400 &&
        (lowerBody.includes("2044") ||
          lowerBody.includes("provider credentials") ||
          lowerBody.includes("byok") ||
          lowerBody.includes("secret"));
      if (
        status === 401 ||
        status === 403 ||
        lowerBody.includes("api_key_invalid") ||
        lowerBody.includes("invalid api key") ||
        lowerBody.includes("unauthorized") ||
        isMissingByok
      ) {
        aliasCooldownUntil.set(`${aliasKeyBase}::*`, Date.now() + INVALID_CREDENTIAL_COOLDOWN_MS);
        console.warn(`[Logix AIGW] ${tag} ${label} auth rejected (${status}); rotating alias`);
        continue;
      }

      const isGeoBlocked =
        status === 400 &&
        (lowerBody.includes("user location is not supported") || lowerBody.includes("location is not supported"));
      if (isGeoBlocked) {
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + TRANSIENT_SERVER_COOLDOWN_MS);
        console.warn(`[Logix AIGW] ${tag} ${label} geo-blocked (400); switching target`);
        break;
      }

      const isSafetyOutage =
        status === 503 && lowerBody.includes("content safety screening");
      if (isSafetyOutage) {
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
        console.warn(`[Logix AIGW] ${tag} ${label} upstream unavailable (503); switching target`);
        break;
      }

      if (status === 404 || status === 410 || lowerBody.includes("model_not_found") || lowerBody.includes("does not exist")) {
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + INVALID_CREDENTIAL_COOLDOWN_MS);
      } else if (status === 502 || status === 503 || status === 504) {
        if (transient5xxRetries < 1 && attempts.length > 1) {
          transient5xxRetries += 1;
          console.warn(`[Logix AIGW] ${tag} ${label} transient server error (${status}); retrying next alias`);
          continue;
        }
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + TRANSIENT_SERVER_COOLDOWN_MS);
      } else if (status >= 500) {
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
      } else {
        targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
      }
      console.warn(`[Logix AIGW] ${tag} ${label} model error (${status}); switching target`);
      break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = msg.includes("abort");
      lastError = isTimeout ? `AIGW_TIMEOUT_${tag}` : msg;
      targetCooldownUntil.set(`${entry.provider}::${model}`, Date.now() + MODEL_OUTAGE_COOLDOWN_MS);
      console.warn(`[Logix AIGW] ${tag} ${label} failed (${lastError}); switching target`);
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new GeminiPoolExhaustedError(lastError, sawQuota);
}

async function runDynamicGatewayRoute(
  ai: AppEnv["Bindings"]["AI"],
  gatewayId: string,
  routeModel: string,
  images: GeminiImagePart[],
  systemPrompt: string,
  userPrompt: string,
  timeoutMs: number,
): Promise<{ text: string; modelTag: string; provider: string; alias: string; slot: number }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const payload = buildOpenAiVisionBody(undefined, images, systemPrompt, userPrompt, false);
    const result = await Promise.race([
      ai.run(routeModel as never, payload as never, { gateway: { id: gatewayId } }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`AIGW_ROUTE_TIMEOUT_${routeModel}`)), timeoutMs);
      }),
    ]);
    const text = extractGatewayResponseText(result, "openai-chat");
    if (text && text.includes("{")) {
      return { text, modelTag: routeModel, provider: "ai-gateway-route", alias: "route", slot: 1 };
    }
    throw new Error(`EMPTY_JSON_${routeModel}`);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runAiGatewayVisionWithFallback(options: {
  ai: AppEnv["Bindings"]["AI"];
  config: AiGatewayPoolConfig;
  images: GeminiImagePart[];
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  thinkingLevelOverride?: "minimal" | "low" | "medium" | "high";
  excludeTags?: Set<string>;
  maxTargets?: number;
}): Promise<{ text: string; modelTag: string; provider: string; alias: string; slot: number }> {
  const { ai, config, images, systemPrompt, userPrompt, timeoutMs, thinkingLevelOverride, excludeTags, maxTargets } = options;
  let sawQuota = false;
  let lastErr: unknown = null;

  if (config.routeModel && (!excludeTags || !excludeTags.has(config.routeModel))) {
    try {
      return await runDynamicGatewayRoute(
        ai,
        config.gatewayId,
        config.routeModel,
        images,
        systemPrompt,
        userPrompt,
        Math.min(timeoutMs, 15_000),
      );
    } catch (err) {
      lastErr = err;
      console.warn(
        `[Logix AIGW] Dynamic route (${config.routeModel}) failed, falling back to provider pool:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  const allTargets = listAiGatewayTargets(config).filter((t) => !excludeTags?.has(t.tag));
  const nowMs = Date.now();
  const ready = allTargets.filter((t) => !isAiGatewayTargetCoolingDown(t.provider.provider, t.model, nowMs));
  const cooled = allTargets
    .filter((t) => isAiGatewayTargetCoolingDown(t.provider.provider, t.model, nowMs))
    .sort(
      (a, b) =>
        (targetCooldownUntil.get(`${a.provider.provider}::${a.model}`) ?? 0) -
        (targetCooldownUntil.get(`${b.provider.provider}::${b.model}`) ?? 0),
    );
  const ordered = (ready.length > 0 ? ready : cooled.slice(0, 1)).slice(
    0,
    maxTargets ?? allTargets.length,
  );

  for (const target of ordered) {
    try {
      return await callAiGatewayVisionTarget({
        ai,
        gatewayId: config.gatewayId,
        gatewayToken: config.gatewayToken,
        target,
        images,
        systemPrompt,
        userPrompt,
        timeoutMs,
        thinkingLevelOverride,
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
    lastErr instanceof Error ? lastErr.message : "ALL_AI_GATEWAY_PROVIDERS_FAILED",
    sawQuota,
  );
}
