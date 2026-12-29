import type { Context } from "hono";
import type { ZodType } from "zod";
import { signFileAccess } from "./crypto";
import type { AppEnv } from "../types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function fail(status: number, code: string, message: string, details?: unknown): never {
  throw new ApiError(status, code, message, details);
}

export async function parseJson<T>(c: Context<AppEnv>, schema: ZodType<T>): Promise<T> {
  const contentType = c.req.header("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    fail(415, "UNSUPPORTED_MEDIA_TYPE", "Kirim data sebagai application/json.");
  }
  let value: unknown;
  try {
    value = await c.req.json();
  } catch {
    fail(400, "INVALID_JSON", "Isi JSON tidak valid.");
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    fail(
      422,
      "INVALID_INPUT",
      "Periksa kembali data yang dikirim.",
      parsed.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    );
  }
  return parsed.data;
}

export function ok<T>(data: T, status = 200, headers?: HeadersInit) {
  return Response.json({ data }, { status, headers });
}

export function now() {
  return new Date().toISOString();
}

export function id() {
  return crypto.randomUUID();
}

export function jsonError(status: number, code: string, message: string, details?: unknown) {
  return Response.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function signedFileUrl(key: string | null | undefined, secret: string | undefined, ttlSeconds = 900) {
  if (!key) return null;
  const encoded = encodeURIComponent(key);
  if (!secret || secret.length < 32) return `/api/files/${encoded}`;
  const { exp, sig } = await signFileAccess(key, secret, ttlSeconds);
  return `/api/files/${encoded}?exp=${exp}&sig=${sig}`;
}

export function csvCell(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return `"${String(value)}"`;
  let text = String(value ?? "");
  if (/^[=+@\t\r]/.test(text) || (/^-/.test(text) && !/^-\d+(\.\d+)?$/.test(text))) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

export function csvResponse(rows: Record<string, unknown>[], filename: string, emptyHeaders: string[] = []) {
  const keys = rows.length ? Object.keys(rows[0]) : emptyHeaders;
  const csv = [
    keys.map(csvCell).join(","),
    ...rows.map((row) => keys.map((key) => csvCell(row[key])).join(",")),
  ].join("\r\n");
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export function logStructuredError(event: Record<string, unknown>) {
  console.error(JSON.stringify({ level: "error", time: now(), ...event }));
}
