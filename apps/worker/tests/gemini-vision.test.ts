import assert from "node:assert/strict";
import test from "node:test";
import {
  GEMINI_INTERACTIONS_URL,
  GEMINI_VISION_MODELS,
  callGeminiVisionModel,
  collectGeminiKeys,
  extractGeminiInteractionText,
  resetGeminiKeyPoolState,
  runGeminiVisionWithFallback,
} from "../src/lib/ai-skills/gemini-vision";
import { runDualBrainStage1, runStage2Verifier } from "../src/lib/ai-skills/vision-ensemble-skill";
import type { AppEnv } from "../src/types";

function makeInteractionResponse(jsonObj: Record<string, unknown>) {
  return new Response(
    JSON.stringify({
      id: "inter_test_1",
      status: "completed",
      steps: [
        { type: "thought", signature: "sig" },
        { type: "model_output", content: [{ type: "text", text: JSON.stringify(jsonObj) }] },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

test("collectGeminiKeys gathers GEMINI_KEY, GEMINI_KEY1..N, GEMINI_API_KEY, and GEMINI_KEYS in order without duplicates", () => {
  const keys = collectGeminiKeys({
    GEMINI_KEY: "AIzaSyKeyZero0000000",
    GEMINI_KEY2: "AIzaSyKeyTwo2222222",
    GEMINI_KEY1: "AIzaSyKeyOne1111111",
    GEMINI_KEY3: "AIzaSyKeyThree33333",
    GEMINI_KEY10: "AIzaSyKeyTen1010101",
    GEMINI_API_KEY: "AIzaSyKeyZero0000000",
    GEMINI_KEYS: "AIzaSyKeyBatchA0000, AIzaSyKeyOne1111111",
    OTHER_SECRET: "ignored_value_12345",
  });

  assert.deepEqual(keys, [
    "AIzaSyKeyBatchA0000",
    "AIzaSyKeyOne1111111",
    "AIzaSyKeyZero0000000",
    "AIzaSyKeyTwo2222222",
    "AIzaSyKeyThree33333",
    "AIzaSyKeyTen1010101",
  ]);
});

test("extractGeminiInteractionText parses Interactions API steps and skips thought blocks", () => {
  const text = extractGeminiInteractionText({
    steps: [
      { type: "thought", summary: "thinking..." },
      { type: "model_output", content: [{ type: "text", text: '{"detectedBrand":"OPPO"}' }] },
    ],
  });
  assert.equal(text, '{"detectedBrand":"OPPO"}');
});

test("callGeminiVisionModel rotates immediately on 429 and 403 and sends Interactions v1 format", async () => {
  resetGeminiKeyPoolState();
  const seenKeys: string[] = [];
  let seenBody: Record<string, unknown> | null = null;
  let seenRevision = "";

  const mockFetch: typeof fetch = async (url, init) => {
    assert.equal(String(url), GEMINI_INTERACTIONS_URL);
    const headers = init?.headers as Record<string, string>;
    seenRevision = headers["Api-Revision"];
    const key = headers["x-goog-api-key"];
    seenKeys.push(key);
    seenBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;

    if (key === "key-alpha-111111") {
      return new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), {
        status: 429,
        headers: { "Retry-After": "30" },
      });
    }
    if (key === "key-beta-222222") {
      return new Response(JSON.stringify({ error: { status: "API_KEY_INVALID" } }), { status: 403 });
    }
    return makeInteractionResponse({ detectedBrand: "Samsung", cameraCount: 3 });
  };

  const res = await callGeminiVisionModel({
    keys: ["key-alpha-111111", "key-beta-222222", "key-gamma-333333"],
    modelConfig: GEMINI_VISION_MODELS[0],
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys prompt",
    userPrompt: "usr prompt",
    timeoutMs: 5000,
    fetchImpl: mockFetch,
  });

  assert.equal(seenRevision, "2026-05-20");
  assert.equal(res.modelTag, "gemini-helium");
  assert.equal(res.keySlot, 3);
  assert.deepEqual(seenKeys, ["key-alpha-111111", "key-beta-222222", "key-gamma-333333"]);
  assert.equal((seenBody as unknown as Record<string, unknown>).store, false);
  assert.equal((seenBody as unknown as Record<string, unknown>).system_instruction, "sys prompt");
  const inputArr = (seenBody as unknown as { input: Record<string, unknown>[] }).input;
  assert.equal(inputArr[1].type, "image");
  assert.equal(inputArr[1].data, "AAAA");
  assert.equal(inputArr[1].mime_type, "image/jpeg");
  assert.equal(inputArr[1].resolution, "high");

  // Next call should skip cooled-down keys 1 & 2 and hit key 3 directly on first attempt.
  seenKeys.length = 0;
  const res2 = await callGeminiVisionModel({
    keys: ["key-alpha-111111", "key-beta-222222", "key-gamma-333333"],
    modelConfig: GEMINI_VISION_MODELS[0],
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
    fetchImpl: mockFetch,
  });
  assert.deepEqual(seenKeys, ["key-gamma-333333"]);
  assert.equal(res2.keySlot, 3);
});

test("runGeminiVisionWithFallback switches to next Gemini model using fresh per-model rate limit bucket", async () => {
  resetGeminiKeyPoolState();
  const attempts: string[] = [];

  const mockFetch: typeof fetch = async (_url, init) => {
    const headers = init?.headers as Record<string, string>;
    const key = headers["x-goog-api-key"];
    const body = JSON.parse(String(init?.body ?? "{}")) as { model: string };
    attempts.push(`${body.model}:${key}`);

    if (body.model === "gemini-helium") {
      return new Response("RESOURCE_EXHAUSTED", { status: 429 });
    }
    return makeInteractionResponse({ detectedBrand: "OPPO", cameraCount: 2 });
  };

  const res = await runGeminiVisionWithFallback({
    keys: ["key-one-11111111", "key-two-22222222"],
    images: [{ role: "full_back", dataUri: "data:image/png;base64,BBBB" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
    fetchImpl: mockFetch,
  });

  assert.equal(res.modelTag, "gemini-3.5-flash-lite");
  assert.ok(attempts.includes("gemini-helium:key-one-11111111"));
  assert.ok(attempts.includes("gemini-helium:key-two-22222222"));
  assert.ok(attempts.some((a) => a.startsWith("gemini-3.5-flash-lite:")));
});

test("runGeminiVisionWithFallback fails over immediately on 503 without wasting attempts across every key", async () => {
  resetGeminiKeyPoolState();
  const attempts: string[] = [];

  const mockFetch: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { model: string };
    attempts.push(body.model);
    if (body.model === "gemini-helium") {
      return new Response("Service Unavailable", { status: 503 });
    }
    return makeInteractionResponse({ detectedBrand: "Samsung", cameraCount: 3 });
  };

  const res = await runGeminiVisionWithFallback({
    keys: ["key-a-11111111", "key-b-22222222", "key-c-33333333", "key-d-44444444"],
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,DDDD" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 10_000,
    fetchImpl: mockFetch,
  });

  assert.equal(res.modelTag, "gemini-3.5-flash-lite");
  assert.deepEqual(attempts, ["gemini-helium", "gemini-3.5-flash-lite"]);

  // Second call should skip cooled-down gemini-helium and hit gemini-3.5-flash-lite immediately.
  attempts.length = 0;
  const res2 = await runGeminiVisionWithFallback({
    keys: ["key-a-11111111", "key-b-22222222", "key-c-33333333", "key-d-44444444"],
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,DDDD" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 10_000,
    fetchImpl: mockFetch,
  });
  assert.equal(res2.modelTag, "gemini-3.5-flash-lite");
  assert.deepEqual(attempts, ["gemini-3.5-flash-lite"]);
});

test("Stage 1 and Stage 2 prefer Gemini pool when keys exist and fall back to Workers AI if Gemini pool is exhausted", async () => {
  resetGeminiKeyPoolState();
  let workersAiCalls = 0;
  const fakeAi = {
    run: async () => {
      workersAiCalls++;
      return {
        response: JSON.stringify({
          detectedBrand: "Vivo",
          cameraVisible: true,
          cameraCount: 2,
          cameraShape: "persegi_panjang",
          cameraLayout: "2-vertikal",
          freeModelGuesses: [{ name: "Vivo Y21s", confidence: 0.8 }],
        }),
      };
    },
  } as unknown as AppEnv["Bindings"]["AI"];

  // 1) Gemini succeeds -> Workers AI is NOT called at all.
  const okFetch: typeof fetch = async () =>
    makeInteractionResponse({
      detectedBrand: "OPPO",
      cameraVisible: true,
      cameraCount: 2,
      cameraShape: "persegi_panjang",
      cameraLayout: "2-vertikal",
      freeModelGuesses: [{ name: "OPPO A57", confidence: 0.86 }],
    });

  const stage1Gemini = await runDualBrainStage1(
    fakeAi,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,CCCC" }],
    "sys",
    "usr",
    5000,
    ["key-live-1111111", "key-live-2222222"],
    okFetch,
  );
  assert.equal(workersAiCalls, 0);
  assert.equal(stage1Gemini.modelTag, "gemini-helium");
  assert.equal(stage1Gemini.features.detectedBrand, "OPPO");

  const stage2Gemini = await runStage2Verifier(
    fakeAi,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,CCCC" }],
    "sys",
    "usr",
    5000,
    ["key-live-1111111"],
    async () => makeInteractionResponse({ verifiedMatches: [{ id: "model-oppo-a57", verdict: "strong_match", confidence: 0.85 }] }),
  );
  assert.equal(workersAiCalls, 0);
  assert.equal(stage2Gemini.modelTag, "gemini-helium");

  // 2) All Gemini keys fail -> automatically falls back to Workers AI cleanly!
  resetGeminiKeyPoolState();
  const failFetch: typeof fetch = async () => new Response("RESOURCE_EXHAUSTED", { status: 429 });
  const stage1Fallback = await runDualBrainStage1(
    fakeAi,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,CCCC" }],
    "sys",
    "usr",
    5000,
    ["key-dead-1111111"],
    failFetch,
  );
  assert.equal(workersAiCalls, 1);
  assert.equal(stage1Fallback.features.detectedBrand, "Vivo");
});
