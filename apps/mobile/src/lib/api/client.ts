import * as Linking from "expo-linking";
import type { ApiErrorBody } from "@starter/shared/types";
import { siteConfig } from "@starter/shared/site";
import { API_URL } from "@/lib/api-url";
import { authClient, clearSession } from "@/lib/auth-client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: ApiErrorBody["error"]["details"],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

type ApiRequest = {
  method?: Method;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  formData?: FormData;
  responseType?: "json" | "text";
  signal?: AbortSignal;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 12_000;
let networkObserver: ((reachable: boolean) => void) | null = null;

export function setNetworkObserver(observer: ((reachable: boolean) => void) | null) {
  networkObserver = observer;
}

function appOrigin() {
  return Linking.createURL("", { scheme: siteConfig.scheme });
}

export function resolveMediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path) || /^file:\/\//i.test(path) || /^data:/i.test(path)) return path;
  return new URL(path, API_URL).toString();
}

export async function apiFetch<T>(
  path: string,
  { method = "GET", query, body, formData, responseType = "json", signal, timeoutMs = DEFAULT_TIMEOUT_MS }: ApiRequest = {},
): Promise<T> {
  const url = new URL(path, API_URL);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }

  const token = await authClient.getToken();
  const headers: Record<string, string> = {
    accept: responseType === "text" ? "text/csv, text/plain, */*" : "application/json",
    "expo-origin": appOrigin(),
  };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined && !formData) headers["content-type"] = "application/json";

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    signal.addEventListener("abort", onCallerAbort, { once: true });
  }
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method,
      signal: controller.signal,
      credentials: "omit",
      headers,
      body: formData ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch (err) {
    if (signal?.aborted && !timedOut) throw err;
    if (err instanceof Error && /Unsupported (FormDataPart|BodyInit)/i.test(err.message)) {
      throw new ApiError(400, "CLIENT_REQUEST_ERROR", "Format file atau permintaan tidak didukung perangkat.");
    }
    if (!timedOut) {
      networkObserver?.(false);
    }
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      timedOut
        ? "Koneksi terlalu lambat atau terputus. Periksa internet lalu coba lagi."
        : "Server tidak dapat dijangkau. Periksa koneksi internet lalu coba lagi.",
    );
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }

  networkObserver?.(true);

  if (response.status === 401 && path !== "/api/auth/login" && path !== "/api/auth/register") {
    await clearSession();
  }

  if (response.status === 204) return undefined as T;

  if (responseType === "text") {
    if (!response.ok) {
      const errPayload = (await response.json().catch(() => null)) as Partial<ApiErrorBody> | null;
      throw new ApiError(
        response.status,
        errPayload?.error?.code ?? "HTTP_ERROR",
        errPayload?.error?.message ?? `Permintaan gagal dengan status ${response.status}.`,
        errPayload?.error?.details,
      );
    }
    return (await response.text()) as T;
  }

  const payload = (await response.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!response.ok) {
    const error = payload?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "HTTP_ERROR",
      error?.message ?? `Permintaan gagal dengan status ${response.status}.`,
      error?.details,
    );
  }
  return payload as T;
}

export function isNetworkError(error: unknown) {
  return error instanceof ApiError && error.status === 0;
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const field = error.details?.[0];
    return field?.field ? `${field.field}: ${field.message}` : error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Terjadi kendala. Coba beberapa saat lagi.";
}
