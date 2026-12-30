/* Warm Yellow, Charcoal, and Warm White tokens from DESIGN.md */
export const colors = {
  canvas: "#F5EBE2",
  bg: "#F8F8F8",
  surface: "#FFFFFF",
  raised: "#F4F2EE",
  border: "#ECECEC",
  borderStrong: "#DCD8D0",

  yellow: "#FDC953",
  yellowPressed: "#EAB43B",
  yellowSoft: "#FCEFCB",
  /* Deep golden-ochre ink for WCAG AA (5.43:1 on #FCEFCB, 6.21:1 on #FFFFFF) */
  yellowText: "#805A04",

  dark: "#212121",
  darkLine: "#454545",
  darkTrack: "#4F4F4F",
  darkText: "#FFFFFF",
  darkCaption: "#B8B8B8",

  /* Semantic primary ink on light surfaces (WCAG AA 6.21:1 on #FFFFFF) */
  primary: "#805A04",
  primaryPressed: "#664702",
  focus: "#1C1C1C",
  onPrimary: "#1C1C1C",

  text: "#1C1C1C",
  textSecondary: "#4A4A4A",
  /* Caption grey passes WCAG AA (6.02:1 on #FFFFFF, 5.66:1 on #F8F8F8) */
  caption: "#636363",
  /* Placeholder and decorative inactive track only */
  textMuted: "#9A9A9A",

  orange: "#F5682A",
  /* Deep burnt orange for small readable text on white (WCAG AA 5.18:1) */
  orangeText: "#C2410C",
  orangeSoft: "#FFF1EB",

  success: "#166534",
  successSoft: "#E8F7EE",
  warning: "#B45309",
  warningSoft: "#FFF5E0",
  danger: "#B91C1C",
  dangerSoft: "#FEECEC",

  /* Secondary highlight aligned with the warm charcoal/orange palette */
  accentViolet: "#C2410C",
  purple: "#212121",
  grid: "#ECECEC",
  paper: "#FFFFFF",
  ink: "#1C1C1C",
} as const;

export type ThemeColors = {
  canvas: string;
  bg: string;
  surface: string;
  raised: string;
  border: string;
  borderStrong: string;
  yellow: string;
  yellowPressed: string;
  yellowSoft: string;
  yellowText: string;
  dark: string;
  darkLine: string;
  darkTrack: string;
  darkText: string;
  darkCaption: string;
  primary: string;
  primaryPressed: string;
  focus: string;
  onPrimary: string;
  text: string;
  textSecondary: string;
  caption: string;
  textMuted: string;
  orange: string;
  orangeText: string;
  orangeSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  accentViolet: string;
  purple: string;
  grid: string;
  paper: string;
  ink: string;
};

export const highContrastColors: ThemeColors = {
  ...colors,
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  raised: "#F0EEE9",
  border: "#595959",
  borderStrong: "#1C1C1C",
  yellowText: "#5C3E00",
  primary: "#5C3E00",
  text: "#000000",
  textSecondary: "#1C1C1C",
  caption: "#333333",
  textMuted: "#595959",
  orangeText: "#9A3412",
  dark: "#121212",
  darkLine: "#8A8A8A",
  darkTrack: "#6B6B6B",
  darkCaption: "#E5E5E5",
};

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;
export const radius = { chip: 7, field: 14, tile: 14, row: 18, card: 24, sheet: 24, screen: 40, pill: 999 } as const;
export const type = { display: 28, title: 20, subtitle: 16, body: 14, caption: 12, hud: 11 } as const;

export const shadows = {
  card: {
    shadowColor: "#3C2D14",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  soft: {
    shadowColor: "#3C2D14",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  nav: {
    shadowColor: "#3C2D14",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.09,
    shadowRadius: 14,
    elevation: 10,
  },
} as const;
