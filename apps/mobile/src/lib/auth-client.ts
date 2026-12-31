import { useSyncExternalStore } from "react";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { siteConfig } from "@starter/shared/site";
import { API_URL } from "@/lib/api-url";

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "owner" | "technician";
  phone: string | null;
  avatarKey: string | null;
  avatarUrl: string | null;
  isActive: boolean;
};

export function displayUsername(user?: Partial<AuthUser> | null): string {
  if (!user) return "";
  if (user.username && user.username.trim()) return user.username.trim();
  if (user.email) return user.email.split("@")[0] ?? user.email;
  return "";
}

export type Session = {
  token: string;
  user: AuthUser;
};

type AuthState = {
  data: Session | null;
  isPending: boolean;
};

const TOKEN_KEY = `${siteConfig.id}_auth_token`;
const USER_KEY = `${siteConfig.id}_auth_user`;
const AUTH_TIMEOUT_MS = 10_000;
const PROBE_TIMEOUT_MS = 5_000;

let state: AuthState = { data: null, isPending: true };
let hydrated = false;
const listeners = new Set<() => void>();
const signOutCleanupCallbacks = new Set<() => Promise<void> | void>();

export function registerSignOutCleanup(callback: () => Promise<void> | void) {
  signOutCleanupCallbacks.add(callback);
  return () => {
    signOutCleanupCallbacks.delete(callback);
  };
}

function emit() {
  listeners.forEach((listener) => listener());
}

function setState(next: AuthState) {
  state = next;
  emit();
}

function appOrigin() {
  return Linking.createURL("", { scheme: siteConfig.scheme });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function persistSession(session: Session | null) {
  if (!session) {
    await Promise.all([
      SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined),
      SecureStore.deleteItemAsync(USER_KEY).catch(() => undefined),
    ]);
    return;
  }
  await Promise.all([
    SecureStore.setItemAsync(TOKEN_KEY, session.token).catch(() => undefined),
    SecureStore.setItemAsync(USER_KEY, JSON.stringify(session.user)).catch(() => undefined),
  ]);
}

async function validateTokenWithServer(token: string): Promise<AuthUser | "unauthorized" | "offline"> {
  try {
    const response = await fetchWithTimeout(
      new URL("/api/auth/session", API_URL).toString(),
      {
        method: "GET",
        credentials: "omit",
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
          "expo-origin": appOrigin(),
        },
      },
      PROBE_TIMEOUT_MS,
    );
    if (response.status === 401 || response.status === 403) return "unauthorized";
    if (!response.ok) return "offline";
    const json = (await response.json()) as { data?: { user?: AuthUser } };
    return json.data?.user ?? "offline";
  } catch {
    return "offline";
  }
}

export async function hydrateSession() {
  if (hydrated) return;
  hydrated = true;
  try {
    const [token, rawUser] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
      SecureStore.getItemAsync(USER_KEY).catch(() => null),
    ]);
    if (!token) {
      setState({ data: null, isPending: false });
      return;
    }
    let cachedUser: AuthUser | null = null;
    if (rawUser) {
      try {
        cachedUser = JSON.parse(rawUser) as AuthUser;
      } catch {
        cachedUser = null;
      }
    }
    if (cachedUser) {
      setState({ data: { token, user: cachedUser }, isPending: false });
    }
    const serverResult = await validateTokenWithServer(token);
    if (serverResult === "unauthorized") {
      await persistSession(null);
      setState({ data: null, isPending: false });
    } else if (serverResult === "offline") {
      setState({ data: cachedUser ? { token, user: cachedUser } : null, isPending: false });
    } else {
      const next = { token, user: serverResult };
      await persistSession(next);
      setState({ data: next, isPending: false });
    }
  } catch {
    setState({ data: null, isPending: false });
  }
}

export function getTokenSync() {
  return state.data?.token ?? null;
}

export async function getToken() {
  if (state.data?.token) return state.data.token;
  return SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
}

export async function updateSessionUser(user: AuthUser) {
  if (!state.data) return;
  const next: Session = { token: state.data.token, user };
  await persistSession(next);
  setState({ data: next, isPending: false });
}

export async function clearSession() {
  await Promise.all([
    persistSession(null),
    ...Array.from(signOutCleanupCallbacks).map((cb) => Promise.resolve(cb()).catch(() => undefined)),
  ]);
  setState({ data: null, isPending: false });
}

export async function refreshSession() {
  const token = await getToken();
  if (!token) {
    setState({ data: null, isPending: false });
    return;
  }
  const result = await validateTokenWithServer(token);
  if (result === "unauthorized") {
    await clearSession();
  } else if (result !== "offline") {
    const next: Session = { token, user: result };
    await persistSession(next);
    setState({ data: next, isPending: false });
  }
}

async function authPost<T>(path: string, body: Record<string, unknown>) {
  const response = await fetchWithTimeout(
    new URL(path, API_URL).toString(),
    {
      method: "POST",
      credentials: "omit",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "expo-origin": appOrigin(),
      },
      body: JSON.stringify(body),
    },
    AUTH_TIMEOUT_MS,
  );
  const payload = (await response.json().catch(() => null)) as
    | { data?: T; error?: { code?: string; message?: string } }
    | null;
  if (!response.ok || !payload?.data) {
    return {
      data: null,
      error: {
        code: payload?.error?.code ?? "HTTP_ERROR",
        message: payload?.error?.message ?? "Permintaan tidak dapat diproses.",
      },
    };
  }
  return { data: payload.data, error: null };
}

export async function getBootstrapStatus(): Promise<{ hasOwner: boolean; offline?: boolean }> {
  try {
    const response = await fetchWithTimeout(
      new URL("/api/auth/status", API_URL).toString(),
      {
        method: "GET",
        credentials: "omit",
        headers: { accept: "application/json", "expo-origin": appOrigin() },
      },
      PROBE_TIMEOUT_MS,
    );
    if (!response.ok) return { hasOwner: false, offline: true };
    const json = (await response.json()) as { data?: { hasOwner: boolean } };
    return { hasOwner: Boolean(json.data?.hasOwner) };
  } catch {
    return { hasOwner: false, offline: true };
  }
}

export const authClient = {
  useSession(): AuthState {
    if (!hydrated) void hydrateSession();
    return useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => state,
      () => state,
    );
  },

  async getToken() {
    return getToken();
  },

  signIn: {
    async username({ username, password }: { username: string; password: string }) {
      const result = await authPost<{ token: string; user: AuthUser }>("/api/auth/login", { username, password });
      if (result.data) {
        const session: Session = { token: result.data.token, user: result.data.user };
        await persistSession(session);
        setState({ data: session, isPending: false });
      }
      return result;
    },
    async email({ email, password }: { email: string; password: string }) {
      return authClient.signIn.username({ username: email, password });
    },
  },

  signUp: {
    async username({
      name,
      username,
      password,
      phone,
    }: {
      name: string;
      username: string;
      password: string;
      phone?: string;
    }) {
      const result = await authPost<{ token: string; user: AuthUser }>("/api/auth/register", {
        name,
        username,
        password,
        ...(phone ? { phone } : {}),
      });
      if (result.data) {
        const session: Session = { token: result.data.token, user: result.data.user };
        await persistSession(session);
        setState({ data: session, isPending: false });
      }
      return result;
    },
    async email({ name, email, password, phone }: { name: string; email: string; password: string; phone?: string }) {
      return authClient.signUp.username({ name, username: email, password, phone });
    },
  },

  async deleteAccount(password: string) {
    const token = await getToken();
    if (!token) {
      return { data: null, error: { code: "UNAUTHORIZED", message: "Sesi tidak ditemukan. Masuk ulang terlebih dulu." } };
    }
    const response = await fetchWithTimeout(
      new URL("/api/auth/account", API_URL).toString(),
      {
        method: "DELETE",
        credentials: "omit",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "expo-origin": appOrigin(),
        },
        body: JSON.stringify({ password }),
      },
      AUTH_TIMEOUT_MS,
    );
    const payload = (await response.json().catch(() => null)) as
      | { data?: { deleted: boolean; id: string }; error?: { code?: string; message?: string } }
      | null;
    if (!response.ok || !payload?.data) {
      return {
        data: null,
        error: {
          code: payload?.error?.code ?? "HTTP_ERROR",
          message: payload?.error?.message ?? "Akun gagal dihapus. Periksa kata sandi lalu coba lagi.",
        },
      };
    }
    await clearSession();
    return { data: payload.data, error: null };
  },

  async signOut() {
    const token = await getToken();
    if (token) {
      await fetchWithTimeout(
        new URL("/api/auth/logout", API_URL).toString(),
        {
          method: "POST",
          credentials: "omit",
          headers: {
            accept: "application/json",
            authorization: `Bearer ${token}`,
            "expo-origin": appOrigin(),
          },
        },
        PROBE_TIMEOUT_MS,
      ).catch(() => undefined);
    }
    await clearSession();
  },
};
