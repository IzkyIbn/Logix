import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colors, darkColors } from "@/theme/tokens";

export const NAV_THEME: Record<"light" | "dark", Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      border: colors.border,
      card: colors.surface,
      notification: colors.copper,
      primary: colors.primary,
      text: colors.text,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: darkColors.bg,
      border: darkColors.border,
      card: darkColors.surface,
      notification: darkColors.copper,
      primary: darkColors.primary,
      text: darkColors.text,
    },
  },
};
