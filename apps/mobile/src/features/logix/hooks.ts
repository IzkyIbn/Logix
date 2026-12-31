import { useQuery } from "@tanstack/react-query";
import { logixApi } from "./api";
import type {
  CustomerDto,
  PhoneModelListItem,
  SparepartDetailDto,
  SparepartDto,
  TransactionListItem,
} from "./types";
import { isNetworkError } from "@/lib/api/client";
import { getOfflineSnapshot, readCache, readCacheSync, saveCache } from "@/lib/offline-store";

async function withCache<T>(cacheKey: string, loader: () => Promise<T>): Promise<T> {
  if (!getOfflineSnapshot().isOnline) {
    const cached = await readCache<T>(cacheKey);
    if (cached) return cached.data;
  }
  try {
    const fresh = await loader();
    void saveCache(cacheKey, fresh);
    return fresh;
  } catch (error) {
    if (isNetworkError(error)) {
      const cached = await readCache<T>(cacheKey);
      if (cached) return cached.data;
    }
    throw error;
  }
}

async function withBaseCacheFallback<Base, Result>(
  baseCacheKey: string,
  loader: () => Promise<Result>,
  derive: (base: Base) => Result | null,
): Promise<Result> {
  if (!getOfflineSnapshot().isOnline) {
    const cached = await readCache<Base>(baseCacheKey);
    if (cached) {
      const derived = derive(cached.data);
      if (derived !== null) return derived;
    }
  }
  try {
    return await loader();
  } catch (error) {
    if (isNetworkError(error)) {
      const cached = await readCache<Base>(baseCacheKey);
      if (cached) {
        const derived = derive(cached.data);
        if (derived !== null) return derived;
      }
    }
    throw error;
  }
}

export function useDashboardSummary(period: "7d" | "30d" | "month") {
  const cacheKey = `dashboard:${period}`;
  return useQuery({
    queryKey: ["dashboard", period],
    initialData: () => readCacheSync<Awaited<ReturnType<typeof logixApi.dashboardSummary>>>(cacheKey) ?? undefined,
    initialDataUpdatedAt: 0,
    placeholderData: (prev) => prev,
    queryFn: () => withCache(cacheKey, () => logixApi.dashboardSummary(period)),
  });
}

export function useSpareparts(params?: { q?: string; category?: string; brand?: string; status?: string; modelId?: string }) {
  const key = JSON.stringify(params ?? {});
  const isBaseList = !params?.q && !params?.category && !params?.brand && !params?.status && !params?.modelId;
  return useQuery({
    queryKey: ["spareparts", key],
    initialData: isBaseList
      ? () =>
          readCacheSync<{ data: SparepartDto[]; meta: { total: number; hasMore: boolean } }>("spareparts:all") ??
          undefined
      : undefined,
    initialDataUpdatedAt: 0,
    placeholderData: (prev) => prev,
    queryFn: () =>
      isBaseList
        ? withCache("spareparts:all", () => logixApi.listSpareparts({ limit: 200 }))
        : withBaseCacheFallback<
            { data: SparepartDto[]; meta: { total: number; hasMore: boolean } },
            { data: SparepartDto[]; meta: { total: number; hasMore: boolean } }
          >(
            "spareparts:all",
            () => logixApi.listSpareparts({ limit: 200, ...params }),
            (base) => {
              if (params?.modelId) return null;
              const q = params?.q?.trim().toLowerCase() ?? "";
              const filtered = base.data.filter((item) => {
                if (q && !`${item.name} ${item.sku} ${item.category} ${item.phoneBrands} ${item.partBrand}`.toLowerCase().includes(q)) {
                  return false;
                }
                if (params?.category && item.category !== params.category) return false;
                if (params?.brand && !item.phoneBrands.toLowerCase().includes(params.brand.toLowerCase())) return false;
                if (params?.status && item.stockStatus !== params.status) return false;
                return true;
              });
              return { data: filtered, meta: { total: filtered.length, hasMore: false } };
            },
          ),
  });
}

export function useSparepart(id?: string) {
  return useQuery({
    queryKey: ["sparepart", id],
    enabled: Boolean(id),
    queryFn: async (): Promise<SparepartDetailDto> => {
      try {
        return await withCache(`sparepart:${id}`, () => logixApi.getSparepart(id!));
      } catch (error) {
        if (isNetworkError(error)) {
          const all = await readCache<{ data: SparepartDto[] }>("spareparts:all");
          const match = all?.data.data.find((part) => part.id === id || part.sku === id);
          if (match) {
            return { ...match, compatibleModels: [] };
          }
        }
        throw error;
      }
    },
  });
}

export function useSparepartMovements(id?: string, params?: { type?: string; from?: string; to?: string }) {
  const isBase = !params?.type && !params?.from && !params?.to;
  return useQuery({
    queryKey: ["sparepart-movements", id, JSON.stringify(params ?? {})],
    enabled: Boolean(id),
    queryFn: () =>
      isBase
        ? withCache(`sparepart-movements:${id}`, () => logixApi.listSparepartMovements(id!, params))
        : logixApi.listSparepartMovements(id!, params),
  });
}

export function usePhoneModels(params?: { q?: string; brand?: string; popularOnly?: string }) {
  const key = JSON.stringify(params ?? {});
  const isBase = !params?.q && !params?.brand && !params?.popularOnly;
  return useQuery({
    queryKey: ["phone-models", key],
    queryFn: () =>
      isBase
        ? withCache("phone-models:all", () => logixApi.listPhoneModels({ limit: 300 }))
        : withBaseCacheFallback<
            { data: PhoneModelListItem[]; meta: { total: number } },
            { data: PhoneModelListItem[]; meta: { total: number } }
          >(
            "phone-models:all",
            () => logixApi.listPhoneModels({ limit: 300, ...params }),
            (base) => {
              const q = params?.q?.trim().toLowerCase() ?? "";
              const filtered = base.data.filter((item) => {
                if (q && !`${item.brand} ${item.model_name} ${item.model_codes ?? ""}`.toLowerCase().includes(q)) {
                  return false;
                }
                if (params?.brand && item.brand.toLowerCase() !== params.brand.toLowerCase()) return false;
                if (params?.popularOnly === "1" && !item.is_popular_id) return false;
                return true;
              });
              return { data: filtered, meta: { total: filtered.length } };
            },
          ),
  });
}

export function usePhoneModel(id?: string) {
  return useQuery({
    queryKey: ["phone-model", id],
    enabled: Boolean(id),
    queryFn: () => withCache(`phone-model:${id}`, () => logixApi.getPhoneModel(id!)),
  });
}

export function usePhoneModelSpareparts(id?: string) {
  return useQuery({
    queryKey: ["phone-model-spareparts", id],
    enabled: Boolean(id),
    queryFn: () => withCache(`phone-model-spareparts:${id}`, () => logixApi.getPhoneModelSpareparts(id!)),
  });
}

export function useServices() {
  return useQuery({
    queryKey: ["services"],
    queryFn: () => withCache("services:all", () => logixApi.listServices()),
  });
}

export function useTransactions(params?: { q?: string; status?: string; from?: string; to?: string }) {
  const key = JSON.stringify(params ?? {});
  const isBase = !params?.q && !params?.status && !params?.from && !params?.to;
  return useQuery({
    queryKey: ["transactions", key],
    initialData: isBase
      ? () =>
          readCacheSync<{ data: TransactionListItem[]; meta: { total: number } }>("transactions:recent") ?? undefined
      : undefined,
    initialDataUpdatedAt: 0,
    placeholderData: (prev) => prev,
    queryFn: () =>
      isBase
        ? withCache("transactions:recent", () => logixApi.listTransactions({ limit: 100 }))
        : withBaseCacheFallback<
            { data: TransactionListItem[]; meta: { total: number } },
            { data: TransactionListItem[]; meta: { total: number } }
          >(
            "transactions:recent",
            () => logixApi.listTransactions({ limit: 100, ...params }),
            (base) => {
              const q = params?.q?.trim().toLowerCase() ?? "";
              const filtered = base.data.filter((item) => {
                if (
                  q &&
                  !`${item.invoice_no} ${item.customer_name ?? ""} ${item.phone_number ?? ""} ${item.phone_brand ?? ""} ${item.phone_model ?? ""} ${item.complaint ?? ""}`
                    .toLowerCase()
                    .includes(q)
                ) {
                  return false;
                }
                if (params?.status && item.status !== params.status) return false;
                if (params?.from && item.created_at < params.from) return false;
                if (params?.to && item.created_at > params.to) return false;
                return true;
              });
              return { data: filtered, meta: { total: filtered.length } };
            },
          ),
  });
}

export function useTransaction(id?: string) {
  return useQuery({
    queryKey: ["transaction", id],
    enabled: Boolean(id),
    queryFn: () => withCache(`transaction:${id}`, () => logixApi.getTransaction(id!)),
  });
}

export function useCustomers(q?: string) {
  return useQuery({
    queryKey: ["customers", q ?? ""],
    queryFn: () =>
      !q
        ? withCache("customers:all", () => logixApi.listCustomers())
        : withBaseCacheFallback<CustomerDto[], CustomerDto[]>(
            "customers:all",
            () => logixApi.listCustomers(q),
            (base) => {
              const needle = q.trim().toLowerCase();
              return base.filter((item) => `${item.name} ${item.phone_number ?? ""}`.toLowerCase().includes(needle));
            },
          ),
  });
}

export function useCustomerTransactions(id?: string) {
  return useQuery({
    queryKey: ["customer-transactions", id],
    enabled: Boolean(id),
    queryFn: () => withCache(`customer-transactions:${id}`, () => logixApi.listCustomerTransactions(id!)),
  });
}

export function useScanHistory() {
  return useQuery({
    queryKey: ["scan-history"],
    initialData: () => readCacheSync<Awaited<ReturnType<typeof logixApi.listScanHistory>>>("scan-history") ?? undefined,
    initialDataUpdatedAt: 0,
    placeholderData: (prev) => prev,
    queryFn: () => withCache("scan-history", () => logixApi.listScanHistory()),
  });
}

export function useLearningSummary() {
  return useQuery({
    queryKey: ["learning-summary"],
    queryFn: () => withCache("learning-summary", () => logixApi.learningSummary()),
  });
}

export function useProfitReport(period: "7d" | "30d" | "month") {
  return useQuery({
    queryKey: ["reports", "profit", period],
    queryFn: () => withCache(`reports:profit:${period}`, () => logixApi.profitReport(period)),
  });
}

export function useStockReport(period: "7d" | "30d" | "month") {
  return useQuery({
    queryKey: ["reports", "stock", period],
    queryFn: () => withCache(`reports:stock:${period}`, () => logixApi.stockReport(period)),
  });
}

export function useShopSettings() {
  return useQuery({
    queryKey: ["shop-settings"],
    queryFn: () => withCache("shop-settings", () => logixApi.getSettings()),
  });
}

export function useTechnicians(enabled: boolean) {
  return useQuery({
    queryKey: ["technicians"],
    enabled,
    queryFn: () => logixApi.listTechnicians(),
  });
}
