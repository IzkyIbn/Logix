import { createContext, useCallback, useContext, type ReactNode } from "react";
import { useRouter } from "expo-router";

export const ROOT_TAB_ORDER = [
  "dashboard",
  "spareparts",
  "scan-camera",
  "transactions",
  "shop-settings",
] as const;

export type RootTabKey = (typeof ROOT_TAB_ORDER)[number];

export type RootTabParams = {
  q?: string;
  category?: string;
  status?: string;
};

export function isRootTabKey(value: string | undefined): value is RootTabKey {
  return Boolean(value && (ROOT_TAB_ORDER as readonly string[]).includes(value));
}

export function buildAppRoute(screen: string, extra?: Record<string, string>) {
  if (isRootTabKey(screen)) {
    return {
      pathname: "/" as const,
      params: { tab: screen, ...extra },
    };
  }
  return {
    pathname: "/[screen]" as const,
    params: { screen, ...extra },
  };
}

export type RootTabsContextValue = {
  inHost: boolean;
  activeTab: RootTabKey;
  isHostFocused: boolean;
  switchTab: (tab: RootTabKey, params?: RootTabParams) => void;
  setSwipeLocked: (key: string, locked: boolean) => void;
  setTabDockOverride: (tab: RootTabKey, node: ReactNode | null) => void;
  setTabKeyboardVisible: (tab: RootTabKey, visible: boolean) => void;
};

export const RootTabsContext = createContext<RootTabsContextValue>({
  inHost: false,
  activeTab: "dashboard",
  isHostFocused: true,
  switchTab: () => undefined,
  setSwipeLocked: () => undefined,
  setTabDockOverride: () => undefined,
  setTabKeyboardVisible: () => undefined,
});

export function useRootTabs() {
  return useContext(RootTabsContext);
}

export function useNavigateRootTab() {
  const router = useRouter();
  const rootTabs = useRootTabs();

  return useCallback(
    (tab: RootTabKey, params?: RootTabParams) => {
      if (rootTabs.inHost) {
        rootTabs.switchTab(tab, params);
        return;
      }
      router.replace({
        pathname: "/",
        params: {
          tab,
          ...(params?.q ? { q: params.q } : {}),
          ...(params?.category ? { category: params.category } : {}),
          ...(params?.status ? { status: params.status } : {}),
        },
      });
    },
    [rootTabs, router],
  );
}
