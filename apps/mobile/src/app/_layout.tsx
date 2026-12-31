import "@/global.css";

import { useEffect, useRef, useState } from "react";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { siteConfig } from "@starter/shared/site";
import { consumeCashierPrefill, setLastScanResult } from "@/features/logix/cashier-draft";
import { AccessibilityProvider, useAccessibility } from "@/lib/accessibility-context";
import { authClient } from "@/lib/auth-client";
import { clearOfflineStoreForSignOut, useOfflineAutoSync } from "@/lib/offline-store";
import { createQueryClient } from "@/lib/query-client";
import { NAV_THEME } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const [queryClient] = useState(createQueryClient);
  const { data: session, isPending } = authClient.useSession();
  const { palette, resolvedScheme, isDark } = useAccessibility();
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
        <Stack screenOptions={{ contentStyle: { backgroundColor: palette.bg } }}>
          <Stack.Protected guard={signedIn} redirectTo="/sign-in">
            <Stack.Screen name="index" options={{ headerShown: false, title: siteConfig.name }} />
            <Stack.Screen name="[screen]" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn} redirectTo="/">
            <Stack.Screen name="sign-in" options={{ headerShown: false }} />
            <Stack.Screen name="sign-up" options={{ headerShown: false }} />
          </Stack.Protected>
        </Stack>
        <PortalHost />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  return (
    <AccessibilityProvider>
      <RootNavigator />
    </AccessibilityProvider>
  );
}
