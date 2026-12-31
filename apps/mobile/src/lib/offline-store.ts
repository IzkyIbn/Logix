import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { logixApi } from "@/features/logix/api";
import type { CreateTransactionInput } from "@/features/logix/types";
import { API_URL } from "@/lib/api-url";
import { registerSignOutCleanup } from "@/lib/auth-client";
import { errorMessage, isNetworkError, setNetworkObserver } from "@/lib/api/client";

export type QueuedTransaction = {
  clientUuid: string;
  queuedAt: string;
  customerLabel: string;
  modelLabel: string;
  itemCount: number;
  total: number;
  lastError?: string | null;
  payload: CreateTransactionInput;
};

export type OfflineSnapshot = {
  isOnline: boolean;
  queue: QueuedTransaction[];
  syncing: boolean;
  lastSyncedAt: string | null;
};

const QUEUE_KEY = "logix:offline_tx_queue:v1";
const CACHE_PREFIX = "logix:cache:v1:";
const LAST_SYNC_KEY = "logix:last_synced_at:v1";
const HEALTH_PROBE_TIMEOUT_MS = 4_000;

let snapshot: OfflineSnapshot = {
  isOnline: true,
  queue: [],
  syncing: false,
  lastSyncedAt: null,
};
let initPromise: Promise<void> | null = null;
let healthProbePromise: Promise<boolean> | null = null;
let activeSyncContext: { queryClient: QueryClient; signedIn: boolean } | null = null;
const listeners = new Set<() => void>();
const memoryFallback = new Map<string, string>();

function emit() {
  listeners.forEach((listener) => listener());
}

function updateSnapshot(patch: Partial<OfflineSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

export function getOfflineSnapshot(): OfflineSnapshot {
  return snapshot;
}

function applyOnlineState(online: boolean) {
  const wasOffline = !snapshot.isOnline;
  if (snapshot.isOnline !== online) {
    updateSnapshot({ isOnline: online });
  }
  onlineManager.setOnline(online);
  if (wasOffline && online && activeSyncContext?.signedIn && snapshot.queue.length > 0) {
    void syncOfflineQueue(activeSyncContext.queryClient);
  }
}

export function reportNetworkReachability(reachable: boolean) {
  applyOnlineState(reachable);
}

setNetworkObserver((reachable) => {
  reportNetworkReachability(reachable);
});

async function probeApiHealth(): Promise<boolean> {
  if (healthProbePromise) return healthProbePromise;
  healthProbePromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HEALTH_PROBE_TIMEOUT_MS);
    try {
      const response = await fetch(new URL("/api/health", API_URL).toString(), {
        method: "GET",
        signal: controller.signal,
        credentials: "omit",
        headers: { accept: "application/json" },
      });
      return response.status > 0;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      healthProbePromise = null;
    }
  })();
  return healthProbePromise;
}

// Android reports isInternetReachable=false on VPNs, Private DNS, and right after reconnect;
// verify against /api/health before flagging the device offline when a network link exists.
async function resolveNetworkOnline(netState: Network.NetworkState, forceProbe = false): Promise<boolean> {
  if (netState.isConnected === false) return false;
  if (!forceProbe && netState.isInternetReachable !== false) return true;
  return probeApiHealth();
}

async function storageGet(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

async function storageSet(key: string, value: string): Promise<void> {
  memoryFallback.set(key, value);
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // Fallback already updated in memory.
  }
}

export function readCacheSync<T>(key: string): T | null {
  const raw = memoryFallback.get(`${CACHE_PREFIX}${key}`);
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as { data: T }).data;
  } catch {
    return null;
  }
}

export async function saveCache<T>(key: string, data: T): Promise<void> {
  const updatedAt = new Date().toISOString();
  const prevMinute = snapshot.lastSyncedAt?.slice(0, 16);
  const nextMinute = updatedAt.slice(0, 16);
  await storageSet(`${CACHE_PREFIX}${key}`, JSON.stringify({ updatedAt, data }));
  if (prevMinute !== nextMinute) {
    await storageSet(LAST_SYNC_KEY, updatedAt);
    updateSnapshot({ lastSyncedAt: updatedAt });
  }
}

export async function readCache<T>(key: string): Promise<{ updatedAt: string; data: T } | null> {
  const raw = await storageGet(`${CACHE_PREFIX}${key}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { updatedAt: string; data: T };
  } catch {
    return null;
  }
}

async function saveQueue(queue: QueuedTransaction[]) {
  updateSnapshot({ queue });
  await storageSet(QUEUE_KEY, JSON.stringify(queue));
}

export function initOfflineStore(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const [rawQueue, lastSync, netState] = await Promise.all([
      storageGet(QUEUE_KEY),
      storageGet(LAST_SYNC_KEY),
      Network.getNetworkStateAsync().catch(() => ({ isConnected: true, isInternetReachable: true })),
    ]);
    let queue: QueuedTransaction[] = [];
    if (rawQueue) {
      try {
        const parsed = JSON.parse(rawQueue);
        if (Array.isArray(parsed)) queue = parsed as QueuedTransaction[];
      } catch {
        queue = [];
      }
    }
    const online = await resolveNetworkOnline(netState);
    updateSnapshot({ queue, lastSyncedAt: lastSync, isOnline: online });
    onlineManager.setOnline(online);
  })();
  return initPromise;
}

export async function refreshConnectivity(
  queryClient?: QueryClient,
  signedIn = false,
  { forceProbe = true }: { forceProbe?: boolean } = {},
): Promise<boolean> {
  await initOfflineStore();
  const netState = await Network.getNetworkStateAsync().catch(() => ({
    isConnected: true,
    isInternetReachable: true,
  }));
  const online = await resolveNetworkOnline(netState, forceProbe || !snapshot.isOnline);
  applyOnlineState(online);
  if (online && signedIn && snapshot.queue.length > 0) {
    void syncOfflineQueue(queryClient);
  }
  return online;
}

export async function enqueueOfflineTransaction(entry: QueuedTransaction) {
  await initOfflineStore();
  const next = [entry, ...snapshot.queue.filter((item) => item.clientUuid !== entry.clientUuid)];
  await saveQueue(next);
}

export async function removeOfflineTransaction(clientUuid: string) {
  await initOfflineStore();
  await saveQueue(snapshot.queue.filter((item) => item.clientUuid !== clientUuid));
}

export async function clearOfflineStoreForSignOut() {
  memoryFallback.clear();
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const logixKeys = allKeys.filter(
      (key) => key.startsWith(CACHE_PREFIX) || key === QUEUE_KEY || key === LAST_SYNC_KEY,
    );
    if (logixKeys.length > 0) {
      await AsyncStorage.multiRemove(logixKeys);
    }
  } catch {
    // Ignore storage cleanup errors when AsyncStorage is unavailable.
  }
  updateSnapshot({ queue: [], syncing: false, lastSyncedAt: null });
}

if (typeof registerSignOutCleanup === "function") {
  registerSignOutCleanup(clearOfflineStoreForSignOut);
}

export async function syncOfflineQueue(queryClient?: QueryClient): Promise<{ synced: number; failed: number }> {
  await initOfflineStore();
  if (snapshot.syncing || snapshot.queue.length === 0) return { synced: 0, failed: 0 };
  updateSnapshot({ syncing: true });

  const batch = [...snapshot.queue].reverse();
  const syncedIds = new Set<string>();
  const errorsById = new Map<string, string>();
  let synced = 0;
  let failed = 0;

  try {
    for (const item of batch) {
      try {
        await logixApi.createTransaction(item.payload);
        syncedIds.add(item.clientUuid);
        synced++;
      } catch (error) {
        failed++;
        errorsById.set(
          item.clientUuid,
          isNetworkError(error) ? "Koneksi belum stabil. Akan dicoba lagi otomatis." : errorMessage(error),
        );
        if (isNetworkError(error)) {
          // Stop draining remaining items while offline; keep untouched entries intact.
          break;
        }
      }
    }

    const nextQueue = snapshot.queue
      .filter((entry) => !syncedIds.has(entry.clientUuid))
      .map((entry) =>
        errorsById.has(entry.clientUuid)
          ? { ...entry, lastError: errorsById.get(entry.clientUuid) }
          : entry,
      );
    await saveQueue(nextQueue);

    const nowIso = synced > 0 ? new Date().toISOString() : snapshot.lastSyncedAt;
    if (synced > 0 && nowIso) await storageSet(LAST_SYNC_KEY, nowIso);
    updateSnapshot({ lastSyncedAt: nowIso });

    if (synced > 0 && queryClient) {
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["spareparts"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    }
    return { synced, failed };
  } finally {
    updateSnapshot({ syncing: false });
  }
}

export function useOfflineStatus() {
  useEffect(() => {
    void initOfflineStore();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => snapshot,
  );
}

export function useOfflineAutoSync(queryClient: QueryClient, signedIn: boolean) {
  useEffect(() => {
    let active = true;
    activeSyncContext = { queryClient, signedIn };

    void initOfflineStore().then(() => {
      if (!active) return;
      if (signedIn && snapshot.isOnline && snapshot.queue.length > 0) {
        void syncOfflineQueue(queryClient);
      }
    });

    const netSub = Network.addNetworkStateListener((netState) => {
      void resolveNetworkOnline(netState).then((online) => {
        if (!active) return;
        applyOnlineState(online);
        if (online && signedIn && snapshot.queue.length > 0) {
          void syncOfflineQueue(queryClient);
        }
      });
    });

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") return;
      void refreshConnectivity(queryClient, signedIn, { forceProbe: !snapshot.isOnline });
    });

    return () => {
      active = false;
      if (activeSyncContext?.queryClient === queryClient) activeSyncContext = null;
      netSub.remove();
      appStateSub.remove();
    };
  }, [queryClient, signedIn]);
}
