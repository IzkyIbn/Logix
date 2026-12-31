import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Appearance, AppState, Dimensions } from "react-native";
import * as SecureStore from "expo-secure-store";
import * as SystemUI from "expo-system-ui";
import type { ThemeWaveState } from "@/components/logix/theme-reveal-overlay";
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

const WAVE_COMMIT_DELAY_MS = 120;
const WAVE_SAFETY_CLEAR_MS = 420;

type AccessibilityContextValue = {
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  reducedMotion: boolean;
  themeMode: ThemeMode;
  resolvedScheme: ResolvedScheme;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode, origin?: RevealOrigin) => void;
  palette: ThemeColors;
  backdropBg: string;
  themeWave: ThemeWaveState | null;
  completeThemeWave: (id: number) => void;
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
  reducedMotion: false,
  themeMode: "system",
  resolvedScheme: "light",
  isDark: false,
  setThemeMode: () => undefined,
  palette: colors,
  backdropBg: colors.bg,
  themeWave: null,
  completeThemeWave: () => undefined,
});

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const initialSystem = Appearance.getColorScheme();
  const [highContrast, setHighContrastState] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [committedScheme, setCommittedScheme] = useState<ResolvedScheme>(() =>
    resolveColorScheme("system", initialSystem),
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  const [themeWave, setThemeWave] = useState<ThemeWaveState | null>(null);

  const themeModeRef = useRef<ThemeMode>(themeMode);
  const committedSchemeRef = useRef<ResolvedScheme>(committedScheme);
  const highContrastRef = useRef<boolean>(highContrast);
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWaveTimers = useCallback(() => {
    if (commitTimerRef.current !== null) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearWaveTimers, [clearWaveTimers]);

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

  const transitionToScheme = useCallback(
    (nextScheme: ResolvedScheme, origin?: RevealOrigin) => {
      clearWaveTimers();

      if (nextScheme === committedSchemeRef.current) {
        setThemeWave(null);
        return;
      }

      if (reducedMotionRef.current) {
        setThemeWave(null);
        committedSchemeRef.current = nextScheme;
        setCommittedScheme(nextScheme);
        return;
      }

      const { width, height } = Dimensions.get("window");
      const id = Date.now() + Math.random();
      const fromPalette = selectThemePalette(committedSchemeRef.current, highContrastRef.current);
      const nextPalette = selectThemePalette(nextScheme, highContrastRef.current);

      setThemeWave({
        id,
        x: origin?.x ?? width / 2,
        y: origin?.y ?? height * 0.72,
        fromBg: fromPalette.bg,
        toBg: nextPalette.bg,
        edgeColor: nextScheme === "dark" ? darkColors.copper : colors.copper,
      });

      commitTimerRef.current = setTimeout(() => {
        commitTimerRef.current = null;
        committedSchemeRef.current = nextScheme;
        setCommittedScheme(nextScheme);
      }, WAVE_COMMIT_DELAY_MS);

      safetyTimerRef.current = setTimeout(() => {
        safetyTimerRef.current = null;
        setThemeWave((current) => (current?.id === id ? null : current));
      }, WAVE_SAFETY_CLEAR_MS);
    },
    [clearWaveTimers],
  );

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
  const backdropBg = themeWave ? themeWave.fromBg : palette.bg;

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(backdropBg).catch(() => undefined);
  }, [backdropBg]);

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

  const completeThemeWave = useCallback((finishedId: number) => {
    setThemeWave((current) => {
      if (current?.id !== finishedId) return current;
      if (safetyTimerRef.current !== null) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      return null;
    });
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        highContrast,
        setHighContrast,
        reducedMotion,
        themeMode,
        resolvedScheme,
        isDark,
        setThemeMode,
        palette,
        backdropBg,
        themeWave,
        completeThemeWave,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  return useContext(AccessibilityContext);
}

export function useThemeColors() {
  return useContext(AccessibilityContext).palette;
}
