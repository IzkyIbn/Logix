import { useEffect, useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Network from "expo-network";
import type { QueryClient } from "@tanstack/react-query";
import { logixApi } from "@/features/logix/api";
import type { CreateTransactionInput } from "@/features/logix/types";
import { errorMessage, isNetworkError } from "@/lib/api/client";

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

type OfflineSnapshot = {
  isOnline: boolean;
  queue: QueuedTransaction[];
  syncing: boolean;
  lastSyncedAt: string | null;
};

const QUEUE_KEY = "logix:offline_tx_queue:v1";
const CACHE_PREFIX = "logix:cache:v1:";
const LAST_SYNC_KEY = "logix:last_synced_at:v1";

let snapshot: OfflineSnapshot = {
  isOnline: true,
  queue: [],
  syncing: false,
  lastSyncedAt: null,
};
let initialized = false;
const listeners = new Set<() => void>();
const memoryFallback = new Map<string, string>();

function emit() {
  listeners.forEach((listener) => listener());
}

function updateSnapshot(patch: Partial<OfflineSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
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

export async function saveCache<T>(key: string, data: T): Promise<void> {
  const updatedAt = new Date().toISOString();
  await storageSet(`${CACHE_PREFIX}${key}`, JSON.stringify({ updatedAt, data }));
  await storageSet(LAST_SYNC_KEY, updatedAt);
  updateSnapshot({ lastSyncedAt: updatedAt });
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
  await storageSet(QUEUE_KEY, JSON.stringify(queue));
  updateSnapshot({ queue });
}

export async function initOfflineStore() {
  if (initialized) return;
  initialized = true;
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
  const online = netState.isConnected !== false && netState.isInternetReachable !== false;
  updateSnapshot({ queue, lastSyncedAt: lastSync, isOnline: online });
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

export async function syncOfflineQueue(queryClient?: QueryClient): Promise<{ synced: number; failed: number }> {
  await initOfflineStore();
  if (snapshot.syncing || snapshot.queue.length === 0) return { synced: 0, failed: 0 };
  updateSnapshot({ syncing: true });
  let synced = 0;
  let failed = 0;
  const remaining: QueuedTransaction[] = [];

  for (const item of [...snapshot.queue].reverse()) {
    try {
      await logixApi.createTransaction(item.payload);
      synced++;
    } catch (error) {
      failed++;
      remaining.unshift({
        ...item,
        lastError: isNetworkError(error) ? "Koneksi belum stabil. Akan dicoba lagi otomatis." : errorMessage(error),
      });
      if (isNetworkError(error)) {
        // Stop draining further items while network is down; keep remaining untouched.
        const unprocessed = snapshot.queue.filter(
          (entry) => entry.clientUuid !== item.clientUuid && !remaining.some((r) => r.clientUuid === entry.clientUuid),
        );
        for (const extra of unprocessed) remaining.push(extra);
        break;
      }
    }
  }

  await saveQueue(remaining);
  const nowIso = synced > 0 ? new Date().toISOString() : snapshot.lastSyncedAt;
  if (synced > 0 && nowIso) await storageSet(LAST_SYNC_KEY, nowIso);
  updateSnapshot({ syncing: false, lastSyncedAt: nowIso });

  if (synced > 0 && queryClient) {
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["spareparts"] });
    void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["reports"] });
  }
  return { synced, failed };
}

export function useOfflineStatus() {
  if (!initialized) void initOfflineStore();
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
    void initOfflineStore();
    const sub = Network.addNetworkStateListener((netState) => {
      const online = netState.isConnected !== false && netState.isInternetReachable !== false;
      updateSnapshot({ isOnline: online });
      if (online && signedIn && snapshot.queue.length > 0) {
        void syncOfflineQueue(queryClient);
      }
    });
    if (signedIn && snapshot.isOnline && snapshot.queue.length > 0) {
      void syncOfflineQueue(queryClient);
    }
    return () => {
      sub.remove();
    };
  }, [queryClient, signedIn]);
}
