import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { z } from "zod";
import { fail, now, id, parseJson, signedFileUrl } from "./http";
import { hashPassword, signToken, verifyPassword, verifyToken } from "./crypto";
import type { AppEnv, SessionUser } from "../types";

const safeUser = "u.id, u.name, u.email, u.role, u.phone, u.avatar_key, u.is_active";
const registerSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    phone: z.string().trim().max(40).optional(),
  })
  .strict();
const loginSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();
const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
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
const technicianSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(128),
    phone: z.string().trim().max(40).optional(),
  })
  .strict();
const activeSchema = z.object({ isActive: z.boolean() }).strict();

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
    return c.json({ data: { hasOwner: Boolean(row?.has_owner) } });
  });

  app.post("/api/auth/register", async (c) => {
    const input = await parseJson(c, registerSchema);
    authSecret(c.env);
    const userId = id();
    const timestamp = now();
    const passwordHash = await hashPassword(input.password);
    const result = await c.env.DB.prepare(
      "INSERT INTO users (id,name,email,password_hash,role,phone,is_active,created_at,updated_at) SELECT ?1,?2,?3,?4,'owner',?5,1,?6,?6 WHERE NOT EXISTS (SELECT 1 FROM users)",
    )
      .bind(userId, input.name, input.email.toLowerCase(), passwordHash, input.phone ?? null, timestamp)
      .run();
    if (!result.meta.changes) {
      fail(409, "OWNER_EXISTS", "Akun pemilik sudah dibuat. Minta pemilik menambahkan akun teknisi.");
    }
    const user = await c.env.DB.prepare(`SELECT ${safeUser} FROM users u WHERE u.id=?1`).bind(userId).first<SessionUser>();
    if (!user) fail(500, "USER_CREATE_FAILED", "Akun tidak dapat dibuat.");
    const session = await createSession(c, user);
    return c.json({ data: session }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    const input = await parseJson(c, loginSchema);
    const user = await c.env.DB.prepare(`SELECT ${safeUser}, u.password_hash FROM users u WHERE u.email=?1 COLLATE NOCASE`)
      .bind(input.email.trim().toLowerCase())
      .first<SessionUser & { password_hash: string }>();
    if (!user || !user.is_active || !(await verifyPassword(input.password, user.password_hash))) {
      fail(401, "INVALID_CREDENTIALS", "Email atau kata sandi salah.");
    }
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

  app.patch("/api/auth/profile", requireAuth, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, profileSchema);
    const user = c.get("user");
    const email = input.email?.toLowerCase() ?? user.email;
    const phone = input.phone !== undefined ? input.phone : user.phone;
    const changedEmail = email !== user.email.toLowerCase();
    try {
      await c.env.DB.prepare("UPDATE users SET name=?1,email=?2,phone=?3,updated_at=?4 WHERE id=?5")
        .bind(input.name, email, phone, now(), user.id)
        .run();
    } catch {
      fail(409, "EMAIL_IN_USE", "Email tersebut sudah dipakai akun lain.");
    }
    if (changedEmail) {
      await c.env.DB.prepare("UPDATE sessions SET revoked_at=?1 WHERE user_id=?2 AND revoked_at IS NULL")
        .bind(now(), user.id)
        .run();
      c.header("Set-Cookie", sessionCookie("", c.req.url, 0));
    }
    const updatedUser = await formatUser({ ...user, name: input.name, email, phone }, c.env.JWT_SECRET);
    return c.json({ data: { ...updatedUser, reauthenticationRequired: changedEmail } });
  });

  app.post("/api/auth/change-password", requireAuth, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, passwordSchema);
    const user = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id=?1")
      .bind(c.get("user").id)
      .first<{ password_hash: string }>();
    if (!user || !(await verifyPassword(input.currentPassword, user.password_hash))) {
      fail(422, "CURRENT_PASSWORD_INVALID", "Kata sandi lama tidak cocok.");
    }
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
    const rows = await c.env.DB.prepare(`SELECT ${safeUser}, u.created_at FROM users u ORDER BY u.role,u.name`).all<
      SessionUser & { created_at: string }
    >();
    const formatted = await Promise.all(
      rows.results.map(async (row) => ({ ...(await formatUser(row, c.env.JWT_SECRET)), createdAt: row.created_at })),
    );
    return c.json({ data: formatted });
  });

  app.post("/api/technicians", requireAuth, requireOwner, requireTrustedOrigin, async (c) => {
    const input = await parseJson(c, technicianSchema);
    const timestamp = now();
    const userId = id();
    const email = input.email.toLowerCase();
    try {
      await c.env.DB.prepare(
        "INSERT INTO users (id,name,email,password_hash,role,phone,is_active,created_at,updated_at) VALUES (?1,?2,?3,?4,'technician',?5,1,?6,?6)",
      )
        .bind(userId, input.name, email, await hashPassword(input.password), input.phone ?? null, timestamp)
        .run();
    } catch {
      fail(409, "EMAIL_IN_USE", "Email tersebut sudah terdaftar.");
    }
    return c.json(
      {
        data: {
          id: userId,
          name: input.name,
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
    if (targetId === c.get("user").id) fail(422, "CANNOT_DISABLE_SELF", "Pemilik tidak dapat menonaktifkan akunnya sendiri.");
    const result = await c.env.DB.prepare("UPDATE users SET is_active=?1,updated_at=?2 WHERE id=?3 AND role='technician'")
      .bind(input.isActive ? 1 : 0, now(), targetId)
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
