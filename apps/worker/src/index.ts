import { Hono } from "hono";
import { cors } from "hono/cors";
import { collectAiGatewayPoolConfig } from "./lib/ai-skills/ai-gateway-pool";
import { collectGeminiKeys } from "./lib/ai-skills/gemini-vision";
import { ApiError, fail, jsonError, logStructuredError, now } from "./lib/http";
import { verifyFileAccess } from "./lib/crypto";
import { canAccessFileKey, isTrustedOrigin, mountAuthRoutes, resolveAuthenticatedSession } from "./lib/auth";
import { getPhoto } from "./lib/photo-storage";
import { catalogRoutes } from "./routes/catalog";
import { inventoryRoutes } from "./routes/inventory";
import { reportRoutes } from "./routes/reports";
import { scanRoutes } from "./routes/scans";
import { shopRoutes } from "./routes/shop";
import { transactionRoutes } from "./routes/transactions";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>();

app.use(
  "*",
  cors({
    origin: (origin, c) => (isTrustedOrigin(origin, c.env) ? origin : null),
    credentials: true,
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "expo-origin"],
    exposeHeaders: ["Content-Disposition", "ETag", "X-Request-Id"],
    maxAge: 600,
  }),
);

app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  c.header("X-Request-Id", requestId);
  await next();
});

app.get("/api/health", (c) => {
  const aiGateway = collectAiGatewayPoolConfig(c.env);
  const geminiKeyCount = collectGeminiKeys(c.env).length;
  return c.json({
    data: {
      status: "ok",
      service: "logix-api",
      aiProvider: aiGateway ? "ai-gateway" : geminiKeyCount > 0 ? "gemini" : "workers-ai",
      time: now(),
    },
  });
});

// Private media access: permitted via short-lived signed URL OR authenticated session with ownership check.
app.get("/api/files/:key", async (c) => {
  const key = c.req.param("key");
  if (!/^(model_[\w-]+|profile_[\w-]+|scan_[\w-]+)\.(jpg|jpeg|png|webp)$/.test(key)) {
    fail(404, "NOT_FOUND", "Foto tidak ditemukan.");
  }
  const url = new URL(c.req.url);
  const exp = url.searchParams.get("exp");
  const sig = url.searchParams.get("sig");
  const signedOk = c.env.JWT_SECRET ? await verifyFileAccess(key, exp, sig, c.env.JWT_SECRET) : false;
  if (!signedOk) {
    const session = await resolveAuthenticatedSession(c);
    if (!session) fail(401, "UNAUTHORIZED", "Tautan foto tidak valid atau kedaluwarsa.");
    const allowed = await canAccessFileKey(c.env.DB, session, key);
    if (!allowed) fail(403, "FORBIDDEN", "Anda tidak memiliki akses ke foto ini.");
  }
  const object = await getPhoto(c.env, key);
  if (!object) fail(404, "NOT_FOUND", "Foto tidak ditemukan.");
  c.header("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(object.body, {
    headers: {
      "Content-Type": object.contentType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      ETag: object.etag,
    },
  });
});

mountAuthRoutes(app);
app.route("/api", inventoryRoutes);
app.route("/api", catalogRoutes);
app.route("/api", shopRoutes);
app.route("/api", transactionRoutes);
app.route("/api", scanRoutes);
app.route("/api", reportRoutes);

app.notFound(() => jsonError(404, "NOT_FOUND", "Endpoint tidak ditemukan."));
app.onError((error, c) => {
  if (error instanceof ApiError) return jsonError(error.status, error.code, error.message, error.details);
  logStructuredError({
    service: "logix-api",
    requestId: c.get("requestId"),
    method: c.req.method,
    path: new URL(c.req.url).pathname,
    userId: c.get("user")?.id ?? "anonymous",
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  return jsonError(500, "INTERNAL_ERROR", "Terjadi kesalahan. Coba lagi beberapa saat.");
});

export default app;
