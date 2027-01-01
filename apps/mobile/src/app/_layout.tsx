import { useEffect, useRef, useState } from "react";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { siteConfig } from "@starter/shared/site";
import { AppUpdateModal } from "@/components/logix/app-update-modal";
import { consumeCashierPrefill, setLastScanResult } from "@/features/logix/cashier-draft";
import { AccessibilityProvider, useAccessibility } from "@/lib/accessibility-context";
import { AppUpdateProvider } from "@/lib/app-update-context";
import { authClient } from "@/lib/auth-client";
import { clearOfflineStoreForSignOut, useOfflineAutoSync } from "@/lib/offline-store";
import { createQueryClient } from "@/lib/query-client";
import { NAV_THEME } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

const ROOT_TAB_SCREENS = new Set(["dashboard", "spareparts", "transactions", "shop-settings"]);

function RootNavigator() {
  const [queryClient] = useState(createQueryClient);
  const { data: session, isPending } = authClient.useSession();
  const { backdropBg, resolvedScheme, isDark, reducedMotion } = useAccessibility();
  const userId = session?.user.id;
  const signedIn = Boolean(session);

  useOfflineAutoSync(queryClient, signedIn);

  useEffect(() => {
    if (!isPending) SplashScreen.hide();
  }, [isPending]);

  const prevUserIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const previous = prevUserIdRef.current;
    prevUserIdRef.current = userId;
    queryClient.clear();
    if (previous && previous !== userId) {
      setLastScanResult(null);
      consumeCashierPrefill();
      void clearOfflineStoreForSignOut();
    }
  }, [userId, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={NAV_THEME[resolvedScheme]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: backdropBg },
            animation: reducedMotion ? "none" : "slide_from_right",
            animationDuration: 210,
            gestureEnabled: true,
          }}
        >
          <Stack.Protected guard={signedIn} redirectTo="/sign-in">
            <Stack.Screen
              name="index"
              options={{
                headerShown: false,
                title: siteConfig.name,
                animation: reducedMotion ? "none" : "fade",
                animationDuration: 160,
              }}
            />
            <Stack.Screen
              name="[screen]"
              options={({ route }) => {
                const screenParam = (route.params as { screen?: string } | undefined)?.screen ?? "";
                const isRootTab = ROOT_TAB_SCREENS.has(screenParam);
                return {
                  headerShown: false,
                  animation: reducedMotion ? "none" : isRootTab ? "fade" : "slide_from_right",
                  animationDuration: isRootTab ? 160 : 210,
                };
              }}
            />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn} redirectTo="/">
            <Stack.Screen
              name="sign-in"
              options={{
                headerShown: false,
                animation: reducedMotion ? "none" : "fade",
                animationDuration: 160,
              }}
            />
            <Stack.Screen
              name="sign-up"
              options={{
                headerShown: false,
                animation: reducedMotion ? "none" : "fade",
                animationDuration: 160,
              }}
            />
          </Stack.Protected>
        </Stack>
        <AppUpdateModal />
        <PortalHost />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  return (
    <AccessibilityProvider>
      <AppUpdateProvider>
        <RootNavigator />
      </AppUpdateProvider>
    </AccessibilityProvider>
  );
}
