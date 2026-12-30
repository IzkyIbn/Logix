import "@/global.css";

import { useEffect, useState } from "react";
import { PortalHost } from "@rn-primitives/portal";
import { QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { siteConfig } from "@starter/shared/site";
import { AccessibilityProvider, useThemeColors } from "@/lib/accessibility-context";
import { authClient } from "@/lib/auth-client";
import { useOfflineAutoSync } from "@/lib/offline-store";
import { createQueryClient } from "@/lib/query-client";
import { NAV_THEME } from "@/lib/theme";

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const [queryClient] = useState(createQueryClient);
  const { data: session, isPending } = authClient.useSession();
  const palette = useThemeColors();
  const userId = session?.user.id;
  const signedIn = Boolean(session);

  useOfflineAutoSync(queryClient, signedIn);

  useEffect(() => {
    if (!isPending) SplashScreen.hide();
  }, [isPending]);

  useEffect(() => {
    queryClient.clear();
  }, [userId, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={NAV_THEME.light}>
        <StatusBar style="dark" />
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
