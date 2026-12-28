import { DarkTheme, type Theme } from "expo-router";
import { colors } from "@/theme/tokens";

export const NAV_THEME: Record<"light" | "dark", Theme> = {
  light: DarkTheme,
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: colors.bg,
      border: colors.border,
      card: colors.surface,
      notification: colors.danger,
      primary: colors.primary,
      text: colors.text,
    },
  },
};
