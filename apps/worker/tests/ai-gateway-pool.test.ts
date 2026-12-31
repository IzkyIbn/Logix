import assert from "node:assert/strict";
import test from "node:test";
import {
  callAiGatewayVisionTarget,
  collectAiGatewayPoolConfig,
  extractGatewayResponseText,
  listAiGatewayTargets,
  resetAiGatewayPoolState,
  runAiGatewayVisionWithFallback,
} from "../src/lib/ai-skills/ai-gateway-pool";
import { runDualBrainStage1, runStage2Verifier } from "../src/lib/ai-skills/vision-ensemble-skill";
import type { AppEnv } from "../src/types";

test("collectAiGatewayPoolConfig parses JSON string or array providers and infers formats and endpoints", () => {
  assert.equal(collectAiGatewayPoolConfig({}), null);

  const fromArray = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-multi",
    AI_GATEWAY_PROVIDERS: [
      {
        provider: "google-ai-studio",
        aliases: ["gemini", "gemini1"],
        models: ["gemini-helium", "gemini-3.5-flash-lite"],
      },
      {
        provider: "custom-zai",
        aliases: ["zai", "zay1"],
        models: ["glm-4.6v-flash"],
      },
      {
        provider: "custom-nvidia",
        aliases: ["nv"],
        models: ["meta/llama-4-scout-17b-16e-instruct"],
      },
      {
        provider: "anthropic",
        aliases: ["claude1"],
        models: ["claude-sonnet-4-5"],
      },
      {
        provider: "groq",
        models: ["meta-llama/llama-4-scout-17b-16e-instruct"],
      },
    ],
  });

  assert.ok(fromArray);
  assert.equal(fromArray.gatewayId, "gw-multi");
  assert.equal(fromArray.providers.length, 5);
  assert.equal(fromArray.providers[0].format, "google-interactions");
  assert.equal(fromArray.providers[0].endpoint, "v1/interactions");
  assert.equal(fromArray.providers[1].format, "openai-chat");
  assert.equal(fromArray.providers[1].endpoint, "chat/completions");
  assert.equal(fromArray.providers[2].format, "openai-chat");
  assert.equal(fromArray.providers[3].format, "anthropic-messages");
  assert.equal(fromArray.providers[3].endpoint, "v1/messages");
  assert.equal(fromArray.providers[4].endpoint, "openai/v1/chat/completions");
  assert.deepEqual(fromArray.providers[4].aliases, ["default"]);

  const fromJsonString = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-json",
    AI_GATEWAY_ROUTE: "dynamic/vision-route",
    AI_GATEWAY_PROVIDERS: JSON.stringify([
      { provider: "openrouter", aliases: ["or1"], models: ["qwen/qwen2.5-vl-72b-instruct"] },
    ]),
  });
  assert.equal(fromJsonString?.routeModel, "dynamic/vision-route");
  assert.equal(fromJsonString?.providers[0].provider, "openrouter");
});

test("extractGatewayResponseText parses OpenAI chat, reasoning fallback, Anthropic blocks, and strips think tags", () => {
  assert.equal(
    extractGatewayResponseText(
      { choices: [{ message: { content: '<think>checking</think>{"detectedBrand":"OPPO"}' } }] },
      "openai-chat",
    ),
    '{"detectedBrand":"OPPO"}',
  );
  assert.equal(
    extractGatewayResponseText(
      { choices: [{ message: { content: "", reasoning_content: '{"detectedBrand":"Vivo"}' } }] },
      "openai-chat",
    ),
    '{"detectedBrand":"Vivo"}',
  );
  assert.equal(
    extractGatewayResponseText(
      { content: [{ type: "text", text: '{"detectedBrand":"Samsung"}' }] },
      "anthropic-messages",
    ),
    '{"detectedBrand":"Samsung"}',
  );
});

test("runAiGatewayVisionWithFallback rotates BYOK aliases and fails over across Gemini -> custom-zai -> custom-nvidia", async () => {
  resetAiGatewayPoolState();
  const attempts: string[] = [];

  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-multi",
    AI_GATEWAY_PROVIDERS: [
      { provider: "google-ai-studio", aliases: ["gemini", "gemini1"], models: ["gemini-3.5-flash-lite"] },
      { provider: "custom-zai", aliases: ["zai", "zay1"], models: ["glm-4.6v-flash"] },
      { provider: "custom-nvidia", aliases: ["nv", "nv1"], models: ["meta/llama-4-scout-17b-16e-instruct"] },
    ],
  })!;

  const fakeAi = {
    gateway: (gwId: string) => ({
      run: async (req: { provider: string; endpoint: string; headers: Record<string, unknown>; query: Record<string, unknown> }) => {
        assert.equal(gwId, "gw-multi");
        assert.equal("Authorization" in req.headers, false, "BYOK must omit Authorization header");
        assert.equal("x-goog-api-key" in req.headers, false, "BYOK must omit x-goog-api-key header");
        assert.equal(req.headers["cf-aig-no-wholesale"], "true");

        const alias = String(req.headers["cf-aig-byok-alias"] ?? "default");
        attempts.push(`${req.provider}:${alias}:${String(req.query.model)}`);

        if (req.provider === "google-ai-studio") {
          return new Response(JSON.stringify({ error: { status: "RESOURCE_EXHAUSTED" } }), { status: 429 });
        }
        if (req.provider === "custom-zai" && alias === "zai") {
          return new Response(JSON.stringify({ error: { message: "rate limit" } }), { status: 429 });
        }
        if (req.provider === "custom-zai" && alias === "zay1") {
          return new Response(JSON.stringify({ error: { message: "invalid api key" } }), { status: 401 });
        }
        if (req.provider === "custom-nvidia" && alias === "nv") {
          return new Response(JSON.stringify({ error: { code: 2044, message: "provider credentials required" } }), { status: 400 });
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    detectedBrand: "Xiaomi",
                    cameraVisible: true,
                    cameraCount: 3,
                    cameraShape: "persegi_panjang",
                    cameraLayout: "3-vertikal",
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  const res = await runAiGatewayVisionWithFallback({
    ai: fakeAi,
    config,
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 8000,
  });

  assert.equal(res.provider, "custom-nvidia");
  assert.equal(res.alias, "nv1");
  assert.equal(res.modelTag, "nvidia/llama-4-scout-17b-16e-instruct");
  assert.deepEqual(attempts, [
    "google-ai-studio:gemini:gemini-3.5-flash-lite",
    "google-ai-studio:gemini1:gemini-3.5-flash-lite",
    "custom-zai:zai:glm-4.6v-flash",
    "custom-zai:zay1:glm-4.6v-flash",
    "custom-nvidia:nv:meta/llama-4-scout-17b-16e-instruct",
    "custom-nvidia:nv1:meta/llama-4-scout-17b-16e-instruct",
  ]);
});

test("Stage 1 uses dynamic route first when AI_GATEWAY_ROUTE is configured and Stage 2 falls back cleanly", async () => {
  resetAiGatewayPoolState();
  const runCalls: { model: string; gatewayId?: string }[] = [];

  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-route",
    AI_GATEWAY_ROUTE: "dynamic/logix-vision",
    AI_GATEWAY_PROVIDERS: [
      { provider: "custom-zai", aliases: ["zai"], models: ["glm-4.6v-flash"] },
    ],
  })!;

  const fakeAi = {
    gateway: () => ({
      run: async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ verifiedMatches: [{ id: "m1", verdict: "strong_match", confidence: 0.86 }] }) } }],
          }),
          { status: 200 },
        ),
    }),
    run: async (model: string, _payload: unknown, opts?: { gateway?: { id: string } }) => {
      runCalls.push({ model, gatewayId: opts?.gateway?.id });
      if (runCalls.length === 1) {
        return {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  detectedBrand: "OPPO",
                  cameraVisible: true,
                  cameraCount: 2,
                  cameraShape: "persegi_panjang",
                  cameraLayout: "2-vertikal",
                  freeModelGuesses: [{ name: "OPPO A57", confidence: 0.85 }],
                }),
              },
            },
          ],
        };
      }
      throw new Error("route temporarily unavailable");
    },
  } as unknown as AppEnv["Bindings"]["AI"];

  const s1 = await runDualBrainStage1(
    fakeAi,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,BBBB" }],
    "sys",
    "usr",
    5000,
    [],
    undefined,
    config,
  );
  assert.equal(s1.modelTag, "dynamic/logix-vision");
  assert.equal(s1.features.detectedBrand, "OPPO");
  assert.deepEqual(runCalls, [{ model: "dynamic/logix-vision", gatewayId: "gw-route" }]);

  const s2 = await runStage2Verifier(
    fakeAi,
    [{ role: "full_back", dataUri: "data:image/jpeg;base64,BBBB" }],
    "sys",
    "usr",
    5000,
    [],
    undefined,
    config,
  );
  assert.equal(s2.modelTag, "zai/glm-4.6v-flash");
  assert.ok(s2.text.includes("strong_match"));
});

test("callAiGatewayVisionTarget supports anthropic-messages format and strips response_format on 400", async () => {
  resetAiGatewayPoolState();
  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-fmt",
    AI_GATEWAY_PROVIDERS: [
      { provider: "anthropic", aliases: ["claude"], models: ["claude-sonnet-4-5"] },
      { provider: "custom-zai", aliases: ["zai"], models: ["glm-4.6v-flash"], jsonMode: true },
    ],
  })!;
  const targets = listAiGatewayTargets(config);

  const seenBodies: Record<string, unknown>[] = [];
  const fakeAi = {
    gateway: () => ({
      run: async (req: { provider: string; headers: Record<string, unknown>; query: Record<string, unknown> }) => {
        seenBodies.push(req.query);
        if (req.provider === "anthropic") {
          assert.equal(req.headers["anthropic-version"], "2023-06-01");
          return new Response(
            JSON.stringify({ content: [{ type: "text", text: '{"detectedBrand":"Apple"}' }] }),
            { status: 200 },
          );
        }
        if ("response_format" in req.query) {
          return new Response("response_format is not supported for this model", { status: 400 });
        }
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"detectedBrand":"Infinix"}' } }] }),
          { status: 200 },
        );
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  const anthropicRes = await callAiGatewayVisionTarget({
    ai: fakeAi,
    gatewayId: "gw-fmt",
    target: targets[0],
    images: [{ role: "full_back", dataUri: "data:image/png;base64,CCCC" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
  });
  assert.equal(anthropicRes.text, '{"detectedBrand":"Apple"}');

  const zaiRes = await callAiGatewayVisionTarget({
    ai: fakeAi,
    gatewayId: "gw-fmt",
    target: targets[1],
    images: [{ role: "full_back", dataUri: "data:image/png;base64,CCCC" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
  });
  assert.equal(zaiRes.text, '{"detectedBrand":"Infinix"}');
  assert.equal(seenBodies.length, 3);
  assert.equal("response_format" in seenBodies[1], true);
  assert.equal("response_format" in seenBodies[2], false);
});

test("custom-* providers use direct provider-native HTTP passthrough via getUrl when AI_GATEWAY_TOKEN is set", async () => {
  resetAiGatewayPoolState();
  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-custom",
    AI_GATEWAY_TOKEN: "cf-aig-test-token",
    AI_GATEWAY_PROVIDERS: [
      {
        provider: "custom-nvidia",
        aliases: ["nv"],
        models: ["nvidia/nemotron-3.5-super-vl-120b-a12b"],
        extraBody: { thinking: { type: "disabled" } },
      },
    ],
  })!;
  const target = listAiGatewayTargets(config)[0];
  let fetchedUrl = "";
  let fetchedHeaders: Record<string, string> = {};
  let fetchedBody: Record<string, unknown> = {};

  const fakeAi = {
    gateway: () => ({
      getUrl: async (provider: string) => `https://gateway.ai.cloudflare.com/v1/acct/gw-custom/${provider}`,
      run: async () => {
        throw new Error("Should use provider-native HTTP fetch when AI_GATEWAY_TOKEN is present for custom-*");
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  const res = await callAiGatewayVisionTarget({
    ai: fakeAi,
    gatewayId: config.gatewayId,
    gatewayToken: config.gatewayToken,
    target,
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
    fetchImpl: async (url, init) => {
      fetchedUrl = String(url);
      fetchedHeaders = (init?.headers ?? {}) as Record<string, string>;
      fetchedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(
        JSON.stringify({ choices: [{ message: { content: '{"detectedBrand":"Redmi"}' } }] }),
        { status: 200 },
      );
    },
  });

  assert.equal(fetchedUrl, "https://gateway.ai.cloudflare.com/v1/acct/gw-custom/custom-nvidia/chat/completions");
  assert.equal(fetchedHeaders["cf-aig-authorization"], "Bearer cf-aig-test-token");
  assert.equal(fetchedHeaders["cf-aig-byok-alias"], "nv");
  assert.equal("Authorization" in fetchedHeaders, false);
  assert.deepEqual(fetchedBody.thinking, { type: "disabled" });
  assert.equal(res.text, '{"detectedBrand":"Redmi"}');
});

test("cooled targets are skipped when ready targets exist and capped to 1 probe when all targets are cooling", async () => {
  resetAiGatewayPoolState();
  const seenModels: string[] = [];

  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-cool",
    AI_GATEWAY_PROVIDERS: [
      {
        provider: "custom-nvidia",
        aliases: ["nv"],
        models: ["model-a", "model-b", "model-c"],
      },
    ],
  })!;

  const fakeAi = {
    gateway: () => ({
      run: async (req: { query: Record<string, unknown> }) => {
        seenModels.push(String(req.query.model));
        return new Response(JSON.stringify({ error: { message: "service unavailable" } }), { status: 503 });
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  await assert.rejects(() =>
    runAiGatewayVisionWithFallback({
      ai: fakeAi,
      config,
      images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
      systemPrompt: "sys",
      userPrompt: "usr",
      timeoutMs: 5000,
    }),
  );
  assert.deepEqual(seenModels, ["model-a", "model-b", "model-c"]);

  seenModels.length = 0;
  await assert.rejects(() =>
    runAiGatewayVisionWithFallback({
      ai: fakeAi,
      config,
      images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
      systemPrompt: "sys",
      userPrompt: "usr",
      timeoutMs: 5000,
    }),
  );
  assert.equal(seenModels.length, 1, "All-cooled fallback should probe only 1 target instead of every dead model");
});

test("thinkingLevelOverride adjusts google-interactions thinking_level per stage", async () => {
  resetAiGatewayPoolState();
  const seenThinking: unknown[] = [];

  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-think",
    AI_GATEWAY_PROVIDERS: [
      {
        provider: "google-ai-studio",
        format: "google-interactions",
        aliases: ["gemini"],
        models: ["gemini-3.5-flash-lite"],
        thinkingLevel: "low",
      },
    ],
  })!;

  const fakeAi = {
    gateway: () => ({
      run: async (req: { query: Record<string, unknown> }) => {
        const gen = req.query.generation_config as { thinking_level?: string } | undefined;
        seenThinking.push(gen?.thinking_level);
        return new Response(
          JSON.stringify({
            steps: [{ type: "model_output", content: [{ type: "text", text: '{"detectedBrand":"OPPO"}' }] }],
          }),
          { status: 200 },
        );
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  await runAiGatewayVisionWithFallback({
    ai: fakeAi,
    config,
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
  });
  await runAiGatewayVisionWithFallback({
    ai: fakeAi,
    config,
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
    thinkingLevelOverride: "medium",
  });

  assert.deepEqual(seenThinking, ["low", "medium"]);
});

test("transient 503 retries a second BYOK alias before failing over to next target", async () => {
  resetAiGatewayPoolState();
  const seenAliases: string[] = [];

  const config = collectAiGatewayPoolConfig({
    AI_GATEWAY_ID: "gw-503",
    AI_GATEWAY_PROVIDERS: [
      {
        provider: "google-ai-studio",
        format: "google-interactions",
        aliases: ["gemini", "gemini1"],
        models: ["gemini-3.5-flash-lite"],
      },
    ],
  })!;

  const fakeAi = {
    gateway: () => ({
      run: async (req: { headers: Record<string, unknown> }) => {
        const alias = String(req.headers["cf-aig-byok-alias"] ?? "default");
        seenAliases.push(alias);
        if (seenAliases.length === 1) {
          return new Response("temporarily unavailable", { status: 503 });
        }
        return new Response(
          JSON.stringify({
            steps: [{ type: "model_output", content: [{ type: "text", text: '{"detectedBrand":"Samsung"}' }] }],
          }),
          { status: 200 },
        );
      },
    }),
  } as unknown as AppEnv["Bindings"]["AI"];

  const res = await runAiGatewayVisionWithFallback({
    ai: fakeAi,
    config,
    images: [{ role: "full_back", dataUri: "data:image/jpeg;base64,AAAA" }],
    systemPrompt: "sys",
    userPrompt: "usr",
    timeoutMs: 5000,
  });

  assert.equal(seenAliases.length, 2);
  assert.equal(res.text, '{"detectedBrand":"Samsung"}');
});
