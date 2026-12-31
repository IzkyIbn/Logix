import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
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
  const initialSystem = Appearance.getColorScheme();
  const [highContrast, setHighContrastState] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [committedScheme, setCommittedScheme] = useState<ResolvedScheme>(() =>
    resolveColorScheme("system", initialSystem),
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  const [reveal, setReveal] = useState<ThemeRevealRequest | null>(null);

  const themeModeRef = useRef<ThemeMode>(themeMode);
  const committedSchemeRef = useRef<ResolvedScheme>(committedScheme);
  const highContrastRef = useRef<boolean>(highContrast);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const pendingRef = useRef<{ id: number; scheme: ResolvedScheme } | null>(null);

  useEffect(() => {
    themeModeRef.current = themeMode;
  }, [themeMode]);

  useEffect(() => {
    committedSchemeRef.current = committedScheme;
  }, [committedScheme]);

  useEffect(() => {
    highContrastRef.current = highContrast;
  }, [highContrast]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  const transitionToScheme = useCallback((nextScheme: ResolvedScheme, origin?: RevealOrigin) => {
    if (nextScheme === committedSchemeRef.current) {
      pendingRef.current = null;
      setReveal(null);
      return;
    }
    if (reducedMotionRef.current) {
      pendingRef.current = null;
      setReveal(null);
      committedSchemeRef.current = nextScheme;
      setCommittedScheme(nextScheme);
      return;
    }
    const { width, height } = Dimensions.get("window");
    const id = Date.now() + Math.random();
    const nextPalette = selectThemePalette(nextScheme, highContrastRef.current);
    pendingRef.current = { id, scheme: nextScheme };
    setReveal({
      id,
      x: origin?.x ?? width / 2,
      y: origin?.y ?? height * 0.72,
      toBg: nextPalette.bg,
      edgeColor: nextScheme === "dark" ? darkColors.copper : colors.copper,
    });
  }, []);

  useEffect(() => {
    const handleSystemScheme = (nextSystem: string | null | undefined) => {
      if (themeModeRef.current !== "system") return;
      const nextScheme = resolveColorScheme("system", nextSystem);
      if (nextScheme === committedSchemeRef.current) return;
      const { width } = Dimensions.get("window");
      transitionToScheme(nextScheme, { x: width / 2, y: 0 });
    };
    const appearanceSub = Appearance.addChangeListener(({ colorScheme }) => {
      handleSystemScheme(colorScheme);
    });
    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") handleSystemScheme(Appearance.getColorScheme());
    });
    return () => {
      appearanceSub.remove();
      appStateSub.remove();
    };
  }, [transitionToScheme]);

  useEffect(() => {
    void Promise.all([
      SecureStore.getItemAsync(HIGH_CONTRAST_KEY).catch(() => null),
      SecureStore.getItemAsync(THEME_MODE_KEY).catch(() => null),
    ]).then(([hc, storedTheme]) => {
      if (hc === "1") {
        highContrastRef.current = true;
        setHighContrastState(true);
      }
      if (storedTheme === "system" || storedTheme === "light" || storedTheme === "dark") {
        themeModeRef.current = storedTheme;
        setThemeModeState(storedTheme);
        const restoredScheme = resolveColorScheme(storedTheme, Appearance.getColorScheme());
        committedSchemeRef.current = restoredScheme;
        setCommittedScheme(restoredScheme);
      }
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) {
          const enabled = Boolean(value);
          reducedMotionRef.current = enabled;
          setReducedMotion(enabled);
        }
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      const enabled = Boolean(value);
      reducedMotionRef.current = enabled;
      setReducedMotion(enabled);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const resolvedScheme = committedScheme;
  const isDark = resolvedScheme === "dark";
  const palette = selectThemePalette(resolvedScheme, highContrast);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.bg).catch(() => undefined);
  }, [palette.bg]);

  const setHighContrast = useCallback((enabled: boolean) => {
    highContrastRef.current = enabled;
    setHighContrastState(enabled);
    void SecureStore.setItemAsync(HIGH_CONTRAST_KEY, enabled ? "1" : "0").catch(() => undefined);
  }, []);

  const setThemeMode = useCallback(
    (nextMode: ThemeMode, origin?: RevealOrigin) => {
      themeModeRef.current = nextMode;
      setThemeModeState(nextMode);
      void SecureStore.setItemAsync(THEME_MODE_KEY, nextMode).catch(() => undefined);
      const nextScheme = resolveColorScheme(nextMode, Appearance.getColorScheme());
      transitionToScheme(nextScheme, origin);
    },
    [transitionToScheme],
  );

  const handleRevealCovered = useCallback((coveredId: number) => {
    const pending = pendingRef.current;
    if (!pending || pending.id !== coveredId) return;
    pendingRef.current = null;
    committedSchemeRef.current = pending.scheme;
    setCommittedScheme(pending.scheme);
  }, []);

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
      <ThemeRevealOverlay
        reveal={reveal}
        onCovered={handleRevealCovered}
        onComplete={handleRevealComplete}
      />
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}

export function useThemeColors() {
  return useContext(AccessibilityContext).palette;
}
