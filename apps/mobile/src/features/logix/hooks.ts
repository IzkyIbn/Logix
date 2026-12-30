import { useQuery } from "@tanstack/react-query";
import { logixApi } from "./api";
import { readCache, saveCache } from "@/lib/offline-store";
import { isNetworkError } from "@/lib/api/client";

async function withCache<T>(cacheKey: string, loader: () => Promise<T>): Promise<T> {
  try {
    const fresh = await loader();
    await saveCache(cacheKey, fresh);
    return fresh;
  } catch (error) {
    if (isNetworkError(error)) {
      const cached = await readCache<T>(cacheKey);
      if (cached) return cached.data;
    }
    throw error;
  }
}

export function useDashboardSummary(period: "7d" | "30d" | "month") {
  return useQuery({
    queryKey: ["dashboard", period],
    queryFn: () => withCache(`dashboard:${period}`, () => logixApi.dashboardSummary(period)),
  });
}

export function useSpareparts(params?: { q?: string; category?: string; brand?: string; status?: string; modelId?: string }) {
  const key = JSON.stringify(params ?? {});
  const isBaseList = !params?.q && !params?.category && !params?.brand && !params?.status && !params?.modelId;
  return useQuery({
    queryKey: ["spareparts", key],
    queryFn: () =>
      isBaseList
        ? withCache("spareparts:all", () => logixApi.listSpareparts({ limit: 200 }))
        : logixApi.listSpareparts({ limit: 200, ...params }),
  });
}

export function useSparepart(id?: string) {
  return useQuery({
    queryKey: ["sparepart", id],
    enabled: Boolean(id),
    queryFn: () => logixApi.getSparepart(id!),
  });
}

export function useSparepartMovements(id?: string, params?: { type?: string; from?: string; to?: string }) {
  return useQuery({
    queryKey: ["sparepart-movements", id, JSON.stringify(params ?? {})],
    enabled: Boolean(id),
    queryFn: () => logixApi.listSparepartMovements(id!, params),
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
        : logixApi.listPhoneModels({ limit: 300, ...params }),
  });
}

export function usePhoneModel(id?: string) {
  return useQuery({
    queryKey: ["phone-model", id],
    enabled: Boolean(id),
    queryFn: () => logixApi.getPhoneModel(id!),
  });
}

export function usePhoneModelSpareparts(id?: string) {
  return useQuery({
    queryKey: ["phone-model-spareparts", id],
    enabled: Boolean(id),
    queryFn: () => logixApi.getPhoneModelSpareparts(id!),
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
    queryFn: () =>
      isBase
        ? withCache("transactions:recent", () => logixApi.listTransactions({ limit: 100 }))
        : logixApi.listTransactions({ limit: 100, ...params }),
  });
}

export function useTransaction(id?: string) {
  return useQuery({
    queryKey: ["transaction", id],
    enabled: Boolean(id),
    queryFn: () => logixApi.getTransaction(id!),
  });
}

export function useCustomers(q?: string) {
  return useQuery({
    queryKey: ["customers", q ?? ""],
    queryFn: () => (!q ? withCache("customers:all", () => logixApi.listCustomers()) : logixApi.listCustomers(q)),
  });
}

export function useCustomerTransactions(id?: string) {
  return useQuery({
    queryKey: ["customer-transactions", id],
    enabled: Boolean(id),
    queryFn: () => logixApi.listCustomerTransactions(id!),
  });
}

export function useScanHistory() {
  return useQuery({
    queryKey: ["scan-history"],
    queryFn: () => logixApi.listScanHistory(),
  });
}

export function useLearningSummary() {
  return useQuery({
    queryKey: ["learning-summary"],
    queryFn: () => logixApi.learningSummary(),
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
