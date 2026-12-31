import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Appearance, AppState, Dimensions } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import {
  ThemeRevealOverlay,
  type ThemeRevealRequest,
} from "@/components/logix/theme-reveal-overlay";
import {
  colors,
  darkColors,
  highContrastColors,
  highContrastDarkColors,
  type ThemeColors,
} from "@/theme/tokens";

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedScheme = "light" | "dark";
export type RevealOrigin = { x: number; y: number };

type AccessibilityContextValue = {
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  themeMode: ThemeMode;
  resolvedScheme: ResolvedScheme;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode, origin?: RevealOrigin) => void;
  palette: ThemeColors;
};

const HIGH_CONTRAST_KEY = "logix_high_contrast";
const THEME_MODE_KEY = "logix_theme_mode";

export function resolveColorScheme(mode: ThemeMode, systemScheme: string | null | undefined): ResolvedScheme {
  if (mode === "light" || mode === "dark") return mode;
  return systemScheme === "dark" ? "dark" : "light";
}

export function selectThemePalette(scheme: ResolvedScheme, highContrast: boolean): ThemeColors {
  if (scheme === "dark") return highContrast ? highContrastDarkColors : darkColors;
  return highContrast ? highContrastColors : colors;
}

const AccessibilityContext = createContext<AccessibilityContextValue>({
  highContrast: false,
  setHighContrast: () => undefined,
  themeMode: "system",
  resolvedScheme: "light",
  isDark: false,
  setThemeMode: () => undefined,
  palette: colors,
});

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [systemScheme, setSystemScheme] = useState<string | null | undefined>(() =>
    Appearance.getColorScheme(),
  );
  const [highContrast, setHighContrastState] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [reveal, setReveal] = useState<ThemeRevealRequest | null>(null);

  useEffect(() => {
    const syncSystemScheme = () => {
      setSystemScheme(Appearance.getColorScheme());
    };
    const appearanceSub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme);
    });
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") syncSystemScheme();
    });
    return () => {
      appearanceSub.remove();
      appStateSub.remove();
    };
  }, []);

  useEffect(() => {
    void Promise.all([
      SecureStore.getItemAsync(HIGH_CONTRAST_KEY).catch(() => null),
      SecureStore.getItemAsync(THEME_MODE_KEY).catch(() => null),
    ]).then(([hc, storedTheme]) => {
      if (hc === "1") setHighContrastState(true);
      if (storedTheme === "system" || storedTheme === "light" || storedTheme === "dark") {
        setThemeModeState(storedTheme);
      }
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReducedMotion(Boolean(value));
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      setReducedMotion(Boolean(value));
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const resolvedScheme = resolveColorScheme(themeMode, systemScheme);
  const isDark = resolvedScheme === "dark";
  const palette = selectThemePalette(resolvedScheme, highContrast);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.bg).catch(() => undefined);
  }, [palette.bg]);

  const setHighContrast = useCallback((enabled: boolean) => {
    setHighContrastState(enabled);
    void SecureStore.setItemAsync(HIGH_CONTRAST_KEY, enabled ? "1" : "0").catch(() => undefined);
  }, []);

  const setThemeMode = useCallback(
    (nextMode: ThemeMode, origin?: RevealOrigin) => {
      const latestSystem = nextMode === "system" ? Appearance.getColorScheme() ?? systemScheme : systemScheme;
      if (nextMode === "system") setSystemScheme(latestSystem);
      const nextScheme = resolveColorScheme(nextMode, latestSystem);
      if (nextScheme !== resolvedScheme && !reducedMotion) {
        const { width, height } = Dimensions.get("window");
        setReveal({
          id: Date.now() + Math.random(),
          x: origin?.x ?? width / 2,
          y: origin?.y ?? height * 0.72,
          fromBg: palette.bg,
          edgeColor: nextScheme === "dark" ? darkColors.copper : colors.copper,
        });
      }
      setThemeModeState(nextMode);
      void SecureStore.setItemAsync(THEME_MODE_KEY, nextMode).catch(() => undefined);
    },
    [palette.bg, reducedMotion, resolvedScheme, systemScheme],
  );

  const handleRevealComplete = useCallback((finishedId: number) => {
    setReveal((current) => (current?.id === finishedId ? null : current));
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        highContrast,
        setHighContrast,
        themeMode,
        resolvedScheme,
        isDark,
        setThemeMode,
        palette,
      }}
    >
      {children}
      <ThemeRevealOverlay reveal={reveal} onComplete={handleRevealComplete} />
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}

export function useThemeColors() {
  return useContext(AccessibilityContext).palette;
}
