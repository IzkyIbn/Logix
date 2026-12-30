import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { CreateTransactionInput } from "@/features/logix/types";
import type { QueuedTransaction } from "@/lib/offline-store";

const mockStorageMap = new Map<string, string>();
const mockAsyncStorage = {
  getItem: jest.fn(async (key: string) => mockStorageMap.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStorageMap.set(key, value);
  }),
  getAllKeys: jest.fn(async () => [...mockStorageMap.keys()]),
  multiRemove: jest.fn(async (keys: string[]) => {
    for (const key of keys) mockStorageMap.delete(key);
  }),
};

type NetworkListener = (state: { isConnected?: boolean; isInternetReachable?: boolean }) => void;
let mockNetworkListeners: NetworkListener[] = [];
const mockNetwork = {
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: jest.fn((listener: NetworkListener) => {
    mockNetworkListeners.push(listener);
    return {
      remove: () => {
        mockNetworkListeners = mockNetworkListeners.filter((item) => item !== listener);
      },
    };
  }),
};

const mockCreateTransaction = jest.fn<(payload: CreateTransactionInput) => Promise<unknown>>();
const mockFetch = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: mockAsyncStorage,
}));

jest.mock("expo-network", () => mockNetwork);

jest.mock("expo-linking", () => ({ createURL: () => "logix://" }));

jest.mock("@/lib/auth-client", () => ({
  authClient: { getToken: jest.fn(async () => "jwt-token-test") },
  clearSession: jest.fn(async () => undefined),
  refreshSession: jest.fn(async () => undefined),
}));

jest.mock("@/features/logix/api", () => ({
  logixApi: {
    createTransaction: (...args: [CreateTransactionInput]) => mockCreateTransaction(...args),
  },
}));

function makeQueuedTx(id: string): QueuedTransaction {
  return {
    clientUuid: id,
    queuedAt: "2026-12-30T10:00:00.000Z",
    customerLabel: `Pelanggan ${id}`,
    modelLabel: "OPPO A57",
    itemCount: 1,
    total: 150_000,
    payload: {
      clientUuid: id,
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 150_000,
      items: [{ itemType: "service", serviceCatalogId: "svc-1", qty: 1 }],
    },
  };
}

function okResponse(body: unknown = { data: { status: "ok" } }): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

function loadOfflineModules() {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const apiClient = require("@/lib/api/client") as typeof import("@/lib/api/client");
  const store = require("@/lib/offline-store") as typeof import("@/lib/offline-store");
  const queryClientModule = require("@/lib/query-client") as typeof import("@/lib/query-client");
  const reactQuery = require("@tanstack/react-query") as typeof import("@tanstack/react-query");
  /* eslint-enable @typescript-eslint/no-require-imports */
  return { apiClient, store, queryClientModule, reactQuery };
}

beforeEach(() => {
  jest.resetModules();
  mockStorageMap.clear();
  mockNetworkListeners = [];
  mockAsyncStorage.getItem.mockClear();
  mockAsyncStorage.setItem.mockClear();
  mockAsyncStorage.getAllKeys.mockClear();
  mockAsyncStorage.multiRemove.mockClear();
  mockNetwork.getNetworkStateAsync.mockReset();
  mockNetwork.getNetworkStateAsync.mockResolvedValue({ isConnected: true, isInternetReachable: true });
  mockNetwork.addNetworkStateListener.mockClear();
  mockCreateTransaction.mockReset();
  mockFetch.mockReset();
  global.fetch = mockFetch as unknown as typeof fetch;
});

describe("offline-store", () => {
  it("does not re-queue an already synced transaction when a later item fails with a network error", async () => {
    const { apiClient, store } = loadOfflineModules();
    const txA = makeQueuedTx("11111111-1111-4111-8111-111111111111");
    const txB = makeQueuedTx("22222222-2222-4222-8222-222222222222");
    const txC = makeQueuedTx("33333333-3333-4333-8333-333333333333");

    await store.enqueueOfflineTransaction(txA);
    await store.enqueueOfflineTransaction(txB);
    await store.enqueueOfflineTransaction(txC);

    // Sync runs oldest-first (A -> B -> C). A succeeds, then B fails with network error.
    mockCreateTransaction
      .mockResolvedValueOnce({ data: { id: "tx-a" } })
      .mockRejectedValueOnce(new apiClient.ApiError(0, "NETWORK_ERROR", "Server tidak dapat dijangkau."));

    const result = await store.syncOfflineQueue();
    expect(result).toEqual({ synced: 1, failed: 1 });

    const remainingIds = JSON.parse(mockStorageMap.get("logix:offline_tx_queue:v1") ?? "[]").map(
      (item: QueuedTransaction) => item.clientUuid,
    );
    expect(remainingIds).not.toContain(txA.clientUuid);
    expect(remainingIds).toContain(txB.clientUuid);
    expect(remainingIds).toContain(txC.clientUuid);
    expect(remainingIds).toHaveLength(2);
  });

  it("preserves a transaction enqueued while syncOfflineQueue is still in flight", async () => {
    const { store } = loadOfflineModules();
    const txA = makeQueuedTx("11111111-1111-4111-8111-111111111111");
    const txD = makeQueuedTx("44444444-4444-4444-8444-444444444444");
    await store.enqueueOfflineTransaction(txA);

    let resolveFirst!: (value: unknown) => void;
    mockCreateTransaction.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const syncPromise = store.syncOfflineQueue();
    await Promise.resolve();
    await store.enqueueOfflineTransaction(txD);

    resolveFirst({ data: { id: "tx-a" } });
    const result = await syncPromise;
    expect(result).toEqual({ synced: 1, failed: 0 });

    const remainingIds = JSON.parse(mockStorageMap.get("logix:offline_tx_queue:v1") ?? "[]").map(
      (item: QueuedTransaction) => item.clientUuid,
    );
    expect(remainingIds).toEqual([txD.clientUuid]);
  });

  it("waits for initial AsyncStorage hydration before enqueueing a new transaction", async () => {
    const txExisting = makeQueuedTx("11111111-1111-4111-8111-111111111111");
    const txNew = makeQueuedTx("22222222-2222-4222-8222-222222222222");
    mockStorageMap.set("logix:offline_tx_queue:v1", JSON.stringify([txExisting]));

    let releaseQueueRead!: (value: string | null) => void;
    mockAsyncStorage.getItem.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseQueueRead = resolve;
        }),
    );

    const { store } = loadOfflineModules();
    const initPromise = store.initOfflineStore();
    const enqueuePromise = store.enqueueOfflineTransaction(txNew);

    releaseQueueRead(JSON.stringify([txExisting]));
    await Promise.all([initPromise, enqueuePromise]);

    const savedIds = JSON.parse(mockStorageMap.get("logix:offline_tx_queue:v1") ?? "[]").map(
      (item: QueuedTransaction) => item.clientUuid,
    );
    expect(savedIds).toEqual([txNew.clientUuid, txExisting.clientUuid]);
  });

  it("stays online when Android reports isConnected=true and isInternetReachable=false if API health responds", async () => {
    mockNetwork.getNetworkStateAsync.mockResolvedValue({ isConnected: true, isInternetReachable: false });
    mockFetch.mockResolvedValue(okResponse());

    const { store } = loadOfflineModules();
    await store.initOfflineStore();

    expect(store.getOfflineSnapshot().isOnline).toBe(true);
  });

  it("marks offline when connected to Wi-Fi without internet and recovers when an API request succeeds", async () => {
    mockNetwork.getNetworkStateAsync.mockResolvedValue({ isConnected: true, isInternetReachable: false });
    mockFetch.mockRejectedValueOnce(new TypeError("Network request failed"));

    const { apiClient, store } = loadOfflineModules();
    await store.initOfflineStore();
    expect(store.getOfflineSnapshot().isOnline).toBe(false);

    mockFetch.mockResolvedValueOnce(okResponse({ data: [] }));
    await apiClient.apiFetch("/api/spareparts");

    expect(store.getOfflineSnapshot().isOnline).toBe(true);
  });

  it("refreshes connectivity and drains queued transactions when connection returns", async () => {
    const txA = makeQueuedTx("55555555-5555-4555-8555-555555555555");
    mockNetwork.getNetworkStateAsync.mockResolvedValueOnce({ isConnected: false, isInternetReachable: false });

    const { store } = loadOfflineModules();
    await store.enqueueOfflineTransaction(txA);
    expect(store.getOfflineSnapshot().isOnline).toBe(false);

    mockNetwork.getNetworkStateAsync.mockResolvedValueOnce({ isConnected: true, isInternetReachable: true });
    mockFetch.mockResolvedValueOnce(okResponse());
    mockCreateTransaction.mockResolvedValueOnce({ data: { id: "tx-5" } });

    const online = await store.refreshConnectivity(undefined, true, { forceProbe: true });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(online).toBe(true);
    expect(store.getOfflineSnapshot().isOnline).toBe(true);
    expect(mockCreateTransaction).toHaveBeenCalledTimes(1);
    expect(store.getOfflineSnapshot().queue).toHaveLength(0);
  });
});

describe("apiFetch timeout and query-client offline mode", () => {
  it("converts a timed-out fetch into a NETWORK_ERROR instead of hanging", async () => {
    const { apiClient } = loadOfflineModules();
    mockFetch.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const err = await apiClient.apiFetch("/api/spareparts", { timeoutMs: 30 }).catch((e) => e);
    expect(err).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("runs cached queries even when onlineManager is offline and does not retry NETWORK_ERROR", async () => {
    const { apiClient, queryClientModule, reactQuery } = loadOfflineModules();
    const qc = queryClientModule.createQueryClient();
    try {
      reactQuery.onlineManager.setOnline(false);

      const queryFn = jest.fn(async () => ({ items: ["cached-lcd"] }));
      const data = await Promise.race([
        qc.fetchQuery({ queryKey: ["spareparts", "offline-test"], queryFn }),
        new Promise<string>((resolve) => setTimeout(() => resolve("PAUSED_TIMED_OUT"), 120)),
      ]);
      expect(data).toEqual({ items: ["cached-lcd"] });
      expect(queryFn).toHaveBeenCalledTimes(1);

      const retryFn = qc.getDefaultOptions().queries?.retry;
      expect(typeof retryFn).toBe("function");
      if (typeof retryFn === "function") {
        expect(retryFn(0, new apiClient.ApiError(0, "NETWORK_ERROR", "offline"))).toBe(false);
        expect(retryFn(0, new apiClient.ApiError(503, "UNAVAILABLE", "server"))).toBe(true);
      }
    } finally {
      qc.clear();
    }
  });
});
