import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { z } from "zod";
import { ApiError, fail, now, id, parseJson, signedFileUrl } from "./http";
import { hashPassword, sha256, signToken, verifyPassword, verifyToken } from "./crypto";
import { deletePhoto } from "./photo-storage";
import type { AppEnv, SessionUser } from "../types";

const safeUser = "u.id, u.shop_id, u.name, u.username, u.email, u.role, u.phone, u.avatar_key, u.is_active";

export function shopIdOf(user: Pick<SessionUser, "id" | "shop_id">) {
  return user.shop_id?.trim() || user.id;
}

export async function canAccessFileKey(
  db: D1Database,
  user: Pick<SessionUser, "id" | "shop_id">,
  key: string,
): Promise<boolean> {
  if (key.startsWith("model_")) return true;
  const shopId = shopIdOf(user);
  if (key.startsWith("profile_")) {
    const owned = await db
      .prepare("SELECT 1 AS ok FROM users WHERE avatar_key=?1 AND COALESCE(shop_id, id)=?2 LIMIT 1")
      .bind(key, shopId)
      .first<{ ok: number }>();
    return Boolean(owned?.ok);
  }
  if (key.startsWith("scan_")) {
    const allowed = await db
      .prepare(
        "SELECT 1 AS ok FROM phone_model_photos WHERE image_key=?1 UNION SELECT 1 AS ok FROM scan_logs s JOIN users u ON u.id=s.user_id WHERE s.image_key=?1 AND COALESCE(u.shop_id, u.id)=?2 LIMIT 1",
      )
      .bind(key, shopId)
      .first<{ ok: number }>();
    return Boolean(allowed?.ok);
  }
  return false;
}

const RATE_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_USER_LIMIT = 15;
const LOGIN_IP_LIMIT = 40;
const REGISTER_IP_LIMIT = 20;
const SENSITIVE_PASSWORD_LIMIT = 10;

export async function rateBucket(scope: string, rawKey: string) {
  const hash = await sha256(new TextEncoder().encode(`${scope}:${rawKey}`));
  return `${scope}:${hash.slice(0, 32)}`;
}

export function clientIpOf(c: Context<AppEnv>) {
  return (
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "local"
  );
}

export async function checkRateLimit(c: Context<AppEnv>, bucket: string, maxAttempts: number) {
  const currentIso = now();
  try {
    const row = await c.env.DB.prepare("SELECT attempts, reset_at FROM auth_rate_limits WHERE bucket=?1")
      .bind(bucket)
      .first<{ attempts: number; reset_at: string }>();
    if (row && row.reset_at > currentIso && row.attempts >= maxAttempts) {
      const retryAfter = Math.max(1, Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000));
      c.header("Retry-After", String(retryAfter));
      fail(429, "TOO_MANY_REQUESTS", "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Allow fallback cleanly if migration 0011 has not been applied yet.
  }
}

export async function incrementRateLimit(c: Context<AppEnv>, bucket: string) {
  const currentIso = now();
  const nextReset = new Date(Date.now() + RATE_WINDOW_MS).toISOString();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM auth_rate_limits WHERE reset_at<=?1").bind(currentIso),
      c.env.DB.prepare(
        "INSERT INTO auth_rate_limits (bucket, attempts, reset_at) VALUES (?1, 1, ?2) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN auth_rate_limits.reset_at<=?3 THEN 1 ELSE auth_rate_limits.attempts+1 END, reset_at=CASE WHEN auth_rate_limits.reset_at<=?3 THEN ?2 ELSE auth_rate_limits.reset_at END",
      ).bind(bucket, nextReset, currentIso),
    ]);
  } catch {
    // Non-blocking if rate-limit table is unavailable.
  }
}

export async function clearRateLimit(c: Context<AppEnv>, bucket: string) {
  try {
    await c.env.DB.prepare("DELETE FROM auth_rate_limits WHERE bucket=?1").bind(bucket).run();
  } catch {
    // Best-effort cleanup.
  }
}

const usernameValueSchema = z
  .string()
  .trim()
  .min(3, "Username minimal 3 karakter.")
  .max(32, "Username maksimal 32 karakter.")
  .regex(/^[a-zA-Z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, garis bawah, atau strip.");

const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    username: usernameValueSchema.optional(),
    email: z.string().trim().email().max(254).optional(),
    password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(128),
    phone: z.string().trim().max(40).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.username || v.email), "Username wajib diisi.");

const loginSchema = z
  .object({
    username: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    password: z.string().min(1).max(128),
  })
  .strict()
  .refine((v) => Boolean(v.username || v.email), "Username wajib diisi.");

const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    username: usernameValueSchema.optional(),
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .strict();

const deleteAccountSchema = z
  .object({
    password: z.string().min(1, "Masukkan kata sandi untuk menghapus akun.").max(128),
  })
  .strict();

const technicianSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    username: usernameValueSchema.optional(),
    email: z.string().trim().email().max(254).optional(),
    password: z.string().min(8).max(128),
    phone: z.string().trim().max(40).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.username || v.email), "Username teknisi wajib diisi.");

const activeSchema = z.object({ isActive: z.boolean() }).strict();

function resolveUsernameInput(input: { username?: string; email?: string }): { username: string; email: string } {
  if (input.username) {
    const clean = input.username.trim().toLowerCase();
    const email = input.email ? input.email.trim().toLowerCase() : `${clean}@logix.local`;
    return { username: clean, email };
  }
  const email = (input.email ?? "").trim().toLowerCase();
  const rawPrefix = (email.split("@")[0] ?? email).replace(/[^a-z0-9._-]/g, "");
  const username = (rawPrefix.length >= 3 ? rawPrefix : `user_${rawPrefix || "akun"}`).slice(0, 32);
  return { username, email };
}

function displayUsername(user: Pick<SessionUser, "username" | "email">) {
  if (user.username && user.username.trim()) return user.username.trim().toLowerCase();
  const prefix = user.email.split("@")[0] ?? user.email;
  return prefix.trim().toLowerCase();
}

export function cookieToken(header?: string) {
  const value = header
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("logix_session="));
  return value ? decodeURIComponent(value.slice("logix_session=".length)) : "";
}

export function authSecret(env: AppEnv["Bindings"]) {
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    fail(503, "AUTH_NOT_CONFIGURED", "Autentikasi belum dikonfigurasi oleh pemilik aplikasi.");
  }
  return env.JWT_SECRET;
}

export function isTrustedOrigin(origin: string | undefined, env: AppEnv["Bindings"]) {
  if (!origin) return false;
  const allowed = [
    env.APP_ORIGIN,
    ...(env.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ];
  if (allowed.includes(origin)) return true;
  if (env.ENVIRONMENT === "development") {
    if (origin.startsWith("exp://")) return true;
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  }
  return false;
}

function sessionCookie(token: string, requestUrl: string, maxAge: number) {
  const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
  return `logix_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

export async function formatUser(user: SessionUser, secret?: string) {
  return {
    id: user.id,
    name: user.name,
    username: displayUsername(user),
    email: user.email,
    role: user.role,
    phone: user.phone,
    avatarKey: user.avatar_key,
    avatarUrl: await signedFileUrl(user.avatar_key, secret),
    isActive: Boolean(user.is_active),
  };
}

export async function resolveAuthenticatedSession(c: Context<AppEnv>) {
  const authorization = c.req.header("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : cookieToken(c.req.header("cookie"));
  if (!token) return null;
  const secretValue = c.env.JWT_SECRET;
  if (!secretValue || secretValue.length < 32) return null;
  const payload = await verifyToken(token, secretValue);
  if (!payload) return null;
  const row = await c.env.DB.prepare(
    `SELECT ${safeUser}, s.id AS session_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?1 AND s.user_id=?2 AND s.revoked_at IS NULL AND s.expires_at>?3`,
  )
    .bind(payload.sid, payload.sub, now())
    .first<SessionUser & { session_id: string }>();
  if (!row || !row.is_active) return null;
  return row;
}

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const authorization = c.req.header("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : cookieToken(c.req.header("cookie"));
  if (!token) fail(401, "UNAUTHORIZED", "Masuk untuk melanjutkan.");
  const payload = await verifyToken(token, authSecret(c.env));
  if (!payload) fail(401, "UNAUTHORIZED", "Sesi tidak berlaku. Silakan masuk kembali.");
  const row = await c.env.DB.prepare(
    `SELECT ${safeUser}, s.id AS session_id FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?1 AND s.user_id=?2 AND s.revoked_at IS NULL AND s.expires_at>?3`,
  )
    .bind(payload.sid, payload.sub, now())
    .first<SessionUser & { session_id: string }>();
  if (!row || !row.is_active) fail(401, "UNAUTHORIZED", "Sesi tidak berlaku. Silakan masuk kembali.");
  c.set("user", row);
  c.set("sessionId", row.session_id);
  await next();
});

export const requireOwner = createMiddleware<AppEnv>(async (c, next) => {
  if (c.get("user").role !== "owner") fail(403, "FORBIDDEN", "Fitur ini hanya tersedia untuk pemilik toko.");
  await next();
});

export const requireTrustedOrigin = createMiddleware<AppEnv>(async (c, next) => {
  const origin = c.req.header("origin") ?? c.req.header("expo-origin");
  if (!isTrustedOrigin(origin, c.env) || c.req.header("sec-fetch-site") === "cross-site") {
    fail(403, "UNTRUSTED_ORIGIN", "Sumber permintaan tidak diizinkan.");
  }
  await next();
});

async function createSession(c: Context<AppEnv>, user: SessionUser) {
  const ttl = Math.min(60 * 60 * 24 * 30, Math.max(60 * 60, Number(c.env.TOKEN_TTL_SECONDS) || 604800));
  const sessionId = id();
  const issuedAt = Math.floor(Date.now() / 1000);
  const secretValue = authSecret(c.env);
  const token = await signToken({ sub: user.id, sid: sessionId, iat: issuedAt, exp: issuedAt + ttl }, secretValue);
  await c.env.DB.prepare("INSERT INTO sessions (id,user_id,expires_at,created_at) VALUES (?1,?2,?3,?4)")
    .bind(sessionId, user.id, new Date((issuedAt + ttl) * 1000).toISOString(), now())
    .run();
  c.header("Set-Cookie", sessionCookie(token, c.req.url, ttl));
  return { token, expiresIn: ttl, user: await formatUser(user, secretValue) };
}

export function mountAuthRoutes(app: import("hono").Hono<AppEnv>) {
  app.get("/api/auth/status", async (c) => {
    const row = await c.env.DB.prepare("SELECT EXISTS(SELECT 1 FROM users) AS has_owner").first<{ has_owner: number }>();
    return c.json({ data: { hasOwner: Boolean(row?.has_owner), registrationOpen: true } });
  });

  app.post("/api/auth/register", async (c) => {
    const ip = clientIpOf(c);
    const registerBucket = await rateBucket("register", ip);
    await checkRateLimit(c, registerBucket, REGISTER_IP_LIMIT);
    const input = await parseJson(c, registerSchema);
    authSecret(c.env);
    await incrementRateLimit(c, registerBucket);
    const { username, email } = resolveUsernameInput(input);
    const existing = await c.env.DB.prepare(
      "SELECT id FROM users WHERE username=?1 COLLATE NOCASE OR email=?2 COLLATE NOCASE LIMIT 1",
    )
      .bind(username, email)
      .first<{ id: string }>();
    if (existing) {
      fail(409, "USERNAME_IN_USE", "Username tersebut sudah dipakai. Pilih username lain.");
    }

    const userId = id();
    const timestamp = now();
    const passwordHash = await hashPassword(input.password);
    try {
      await c.env.DB.prepare(
        "INSERT INTO users (id,shop_id,name,username,email,password_hash,role,phone,is_active,created_at,updated_at) VALUES (?1,?1,?2,?3,?4,?5,'owner',?6,1,?7,?7)",
      )
        .bind(userId, input.name, username, email, passwordHash, input.phone ?? null, timestamp)
        .run();
    } catch {
      fail(409, "USERNAME_IN_USE", "Username tersebut sudah dipakai. Pilih username lain.");
    }
    const user = await c.env.DB.prepare(`SELECT ${safeUser} FROM users u WHERE u.id=?1`).bind(userId).first<SessionUser>();
    if (!user) fail(500, "USER_CREATE_FAILED", "Akun tidak dapat dibuat.");
    const session = await createSession(c, user);
    return c.json({ data: session }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    const ip = clientIpOf(c);
    const ipBucket = await rateBucket("login-ip", ip);
    await checkRateLimit(c, ipBucket, LOGIN_IP_LIMIT);
    const input = await parseJson(c, loginSchema);
    const identifier = (input.username ?? input.email ?? "").trim().toLowerCase();
    const pairBucket = await rateBucket("login-pair", `${ip}|${identifier}`);
    await checkRateLimit(c, pairBucket, LOGIN_IP_USER_LIMIT);
    const user = await c.env.DB.prepare(
      `SELECT ${safeUser}, u.password_hash FROM users u WHERE u.username=?1 COLLATE NOCASE OR u.email=?1 COLLATE NOCASE LIMIT 1`,
    )
      .bind(identifier)
      .first<SessionUser & { password_hash: string }>();
    if (!user || !user.is_active || !(await verifyPassword(input.password, user.password_hash))) {
      await Promise.all([incrementRateLimit(c, ipBucket), incrementRateLimit(c, pairBucket)]);
      fail(401, "INVALID_CREDENTIALS", "Username atau kata sandi salah.");
    }
    await clearRateLimit(c, pairBucket);
    const session = await createSession(c, user);
    return c.json({ data: session });
  });

  app.get("/api/auth/session", requireAuth, async (c) => {
    return c.json({ data: { user: await formatUser(c.get("user"), c.env.JWT_SECRET) } });
  });

  app.post("/api/auth/logout", requireAuth, requireTrustedOrigin, async (c) => {
    await c.env.DB.prepare("UPDATE sessions SET revoked_at=?1 WHERE id=?2").bind(now(), c.get("sessionId")).run();
    c.header("Set-Cookie", sessionCookie("", c.req.url, 0));
    return c.json({ data: { signedOut: true } });
  });

  app.delete("/api/auth/account", requireAuth, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, deleteAccountSchema);
    const currentUser = c.get("user");
    const bucket = await rateBucket("delete-account", currentUser.id);
    await checkRateLimit(c, bucket, SENSITIVE_PASSWORD_LIMIT);
    const secretRow = await c.env.DB.prepare("SELECT password_hash, avatar_key FROM users WHERE id=?1")
      .bind(currentUser.id)
      .first<{ password_hash: string; avatar_key: string | null }>();
    if (!secretRow || !(await verifyPassword(input.password, secretRow.password_hash))) {
      await incrementRateLimit(c, bucket);
      fail(422, "CURRENT_PASSWORD_INVALID", "Kata sandi tidak cocok. Masukkan kata sandi akun Anda untuk menghapus.");
    }
    await clearRateLimit(c, bucket);

    const shopId = shopIdOf(currentUser);
    const fallbackUser = await c.env.DB.prepare(
      "SELECT id, role FROM users WHERE id!=?1 AND COALESCE(shop_id, id)=?2 ORDER BY is_active DESC, role ASC, created_at ASC LIMIT 1",
    )
      .bind(currentUser.id, shopId)
      .first<{ id: string; role: string }>();

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare("UPDATE scan_corrections SET user_id=NULL WHERE user_id=?1").bind(currentUser.id),
      c.env.DB.prepare("UPDATE scan_logs SET user_id=NULL WHERE user_id=?1").bind(currentUser.id),
    ];

    if (fallbackUser) {
      if (currentUser.role === "owner" && fallbackUser.role !== "owner") {
        statements.push(
          c.env.DB.prepare("UPDATE users SET role='owner', updated_at=?1 WHERE id=?2").bind(now(), fallbackUser.id),
        );
      }
      statements.push(
        c.env.DB.prepare("UPDATE transactions SET technician_id=NULL WHERE technician_id=?1").bind(currentUser.id),
        c.env.DB.prepare("UPDATE stock_movements SET user_id=?1 WHERE user_id=?2").bind(fallbackUser.id, currentUser.id),
        c.env.DB.prepare("UPDATE sparepart_import_batches SET user_id=?1 WHERE user_id=?2").bind(fallbackUser.id, currentUser.id),
        c.env.DB.prepare("UPDATE transaction_cancellations SET user_id=?1 WHERE user_id=?2").bind(fallbackUser.id, currentUser.id),
      );
    } else {
      statements.push(
        c.env.DB.prepare(
          "DELETE FROM transaction_cancellations WHERE user_id=?1 OR transaction_id IN (SELECT id FROM transactions WHERE shop_id=?2)",
        ).bind(currentUser.id, shopId),
        c.env.DB.prepare("DELETE FROM transactions WHERE shop_id=?1").bind(shopId),
        c.env.DB.prepare("DELETE FROM stock_movements WHERE shop_id=?1 OR user_id=?2").bind(shopId, currentUser.id),
        c.env.DB.prepare("DELETE FROM sparepart_import_batches WHERE shop_id=?1 OR user_id=?2").bind(shopId, currentUser.id),
        c.env.DB.prepare("DELETE FROM sparepart_compatibility WHERE sparepart_id IN (SELECT id FROM spareparts WHERE shop_id=?1)").bind(shopId),
        c.env.DB.prepare("DELETE FROM spareparts WHERE shop_id=?1").bind(shopId),
        c.env.DB.prepare("DELETE FROM service_catalog WHERE shop_id=?1").bind(shopId),
        c.env.DB.prepare("DELETE FROM customers WHERE shop_id=?1").bind(shopId),
        c.env.DB.prepare("DELETE FROM app_settings WHERE id=?1").bind(shopId),
      );
    }

    statements.push(
      c.env.DB.prepare("DELETE FROM sessions WHERE user_id=?1").bind(currentUser.id),
      c.env.DB.prepare("DELETE FROM users WHERE id=?1").bind(currentUser.id),
    );

    await c.env.DB.batch(statements);

    if (secretRow.avatar_key) {
      await deletePhoto(c.env, secretRow.avatar_key);
    }

    c.header("Set-Cookie", sessionCookie("", c.req.url, 0));
    return c.json({ data: { deleted: true, id: currentUser.id } });
  });

  app.patch("/api/auth/profile", requireAuth, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, profileSchema);
    const user = c.get("user");
    const currentUsername = displayUsername(user);
    const nextUsername = input.username ? input.username.trim().toLowerCase() : currentUsername;
    const nextEmail = input.email
      ? input.email.trim().toLowerCase()
      : nextUsername !== currentUsername && user.email.endsWith("@logix.local")
        ? `${nextUsername}@logix.local`
        : user.email;
    const phone = input.phone !== undefined ? input.phone : user.phone;
    const changedLogin = nextUsername !== currentUsername || nextEmail !== user.email.toLowerCase();
    try {
      await c.env.DB.prepare("UPDATE users SET name=?1,username=?2,email=?3,phone=?4,updated_at=?5 WHERE id=?6")
        .bind(input.name, nextUsername, nextEmail, phone, now(), user.id)
        .run();
    } catch {
      fail(409, "USERNAME_IN_USE", "Username tersebut sudah dipakai akun lain.");
    }
    if (changedLogin) {
      await c.env.DB.prepare("UPDATE sessions SET revoked_at=?1 WHERE user_id=?2 AND revoked_at IS NULL")
        .bind(now(), user.id)
        .run();
      c.header("Set-Cookie", sessionCookie("", c.req.url, 0));
    }
    const updatedUser = await formatUser(
      { ...user, name: input.name, username: nextUsername, email: nextEmail, phone },
      c.env.JWT_SECRET,
    );
    return c.json({ data: { ...updatedUser, reauthenticationRequired: changedLogin } });
  });

  app.post("/api/auth/change-password", requireAuth, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, passwordSchema);
    const userId = c.get("user").id;
    const bucket = await rateBucket("change-password", userId);
    await checkRateLimit(c, bucket, SENSITIVE_PASSWORD_LIMIT);
    const user = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id=?1")
      .bind(userId)
      .first<{ password_hash: string }>();
    if (!user || !(await verifyPassword(input.currentPassword, user.password_hash))) {
      await incrementRateLimit(c, bucket);
      fail(422, "CURRENT_PASSWORD_INVALID", "Kata sandi lama tidak cocok.");
    }
    await clearRateLimit(c, bucket);
    const timestamp = now();
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET password_hash=?1,password_updated_at=?2,updated_at=?2 WHERE id=?3").bind(
        await hashPassword(input.newPassword),
        timestamp,
        c.get("user").id,
      ),
      c.env.DB.prepare("UPDATE sessions SET revoked_at=?1 WHERE user_id=?2 AND revoked_at IS NULL").bind(
        timestamp,
        c.get("user").id,
      ),
    ]);
    c.header("Set-Cookie", sessionCookie("", c.req.url, 0));
    return c.json({ data: { reauthenticationRequired: true } });
  });

  app.get("/api/technicians", requireAuth, requireOwner, async (c) => {
    const shopId = shopIdOf(c.get("user"));
    const rows = await c.env.DB.prepare(
      `SELECT ${safeUser}, u.created_at FROM users u WHERE COALESCE(u.shop_id, u.id)=?1 ORDER BY u.role,u.name`,
    )
      .bind(shopId)
      .all<SessionUser & { created_at: string }>();
    const formatted = await Promise.all(
      rows.results.map(async (row) => ({ ...(await formatUser(row, c.env.JWT_SECRET)), createdAt: row.created_at })),
    );
    return c.json({ data: formatted });
  });

  app.post("/api/technicians", requireAuth, requireOwner, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, technicianSchema);
    const timestamp = now();
    const userId = id();
    const shopId = shopIdOf(c.get("user"));
    const { username, email } = resolveUsernameInput(input);
    try {
      await c.env.DB.prepare(
        "INSERT INTO users (id,shop_id,name,username,email,password_hash,role,phone,is_active,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,'technician',?7,1,?8,?8)",
      )
        .bind(userId, shopId, input.name, username, email, await hashPassword(input.password), input.phone ?? null, timestamp)
        .run();
    } catch {
      fail(409, "USERNAME_IN_USE", "Username tersebut sudah terdaftar.");
    }
    return c.json(
      {
        data: {
          id: userId,
          name: input.name,
          username,
          email,
          role: "technician" as const,
          phone: input.phone ?? null,
          avatarKey: null,
          avatarUrl: null,
          isActive: true,
        },
      },
      201,
    );
  });

  app.patch("/api/technicians/:id", requireAuth, requireOwner, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, activeSchema);
    const targetId = c.req.param("id");
    const shopId = shopIdOf(c.get("user"));
    if (targetId === c.get("user").id) fail(422, "CANNOT_DISABLE_SELF", "Pemilik tidak dapat menonaktifkan akunnya sendiri.");
    const result = await c.env.DB.prepare(
      "UPDATE users SET is_active=?1,updated_at=?2 WHERE id=?3 AND role='technician' AND COALESCE(shop_id, id)=?4",
    )
      .bind(input.isActive ? 1 : 0, now(), targetId, shopId)
      .run();
    if (!result.meta.changes) fail(404, "NOT_FOUND", "Akun teknisi tidak ditemukan.");
    if (!input.isActive) {
      await c.env.DB.prepare("UPDATE sessions SET revoked_at=?1 WHERE user_id=?2 AND revoked_at IS NULL")
        .bind(now(), targetId)
        .run();
    }
    return c.json({ data: { id: targetId, isActive: input.isActive } });
  });
}
