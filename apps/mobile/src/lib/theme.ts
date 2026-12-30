import { DefaultTheme, type Theme } from "expo-router";
import { colors } from "@/theme/tokens";

export const NAV_THEME: Record<"light" | "dark", Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      border: colors.border,
      card: colors.surface,
      notification: colors.orange,
      primary: colors.dark,
      text: colors.text,
    },
  },
  dark: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      border: colors.border,
      card: colors.surface,
      notification: colors.orange,
      primary: colors.dark,
      text: colors.text,
    },
  },
};
