import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { colors, highContrastColors, type ThemeColors } from "@/theme/tokens";

type AccessibilityContextValue = {
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  palette: ThemeColors;
};

const STORAGE_KEY = "logix_high_contrast";

const AccessibilityContext = createContext<AccessibilityContextValue>({
  highContrast: false,
  setHighContrast: () => undefined,
  palette: colors,
});

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [highContrast, setHighContrastState] = useState(false);

  useEffect(() => {
    void SecureStore.getItemAsync(STORAGE_KEY)
      .then((value) => {
        if (value === "1") setHighContrastState(true);
      })
      .catch(() => undefined);
  }, []);

  function setHighContrast(enabled: boolean) {
    setHighContrastState(enabled);
    void SecureStore.setItemAsync(STORAGE_KEY, enabled ? "1" : "0").catch(() => undefined);
  }

  return (
    <AccessibilityContext.Provider
      value={{
        highContrast,
        setHighContrast,
        palette: highContrast ? highContrastColors : colors,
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
