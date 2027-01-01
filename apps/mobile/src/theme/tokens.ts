import { Platform } from "react-native";

export const fonts = {
  regular: Platform.select({ android: "AlbertSans", ios: "Albert Sans", default: "Albert Sans" }),
  medium: Platform.select({ android: "AlbertSans", ios: "Albert Sans", default: "Albert Sans" }),
  semibold: Platform.select({ android: "AlbertSans", ios: "Albert Sans", default: "Albert Sans" }),
  bold: Platform.select({ android: "AlbertSans", ios: "Albert Sans", default: "Albert Sans" }),
  // Reserved exclusively for technical codes (SKU, Invoice, model codes, IMEI).
  mono: Platform.select({ android: "JetBrainsMono", ios: "JetBrains Mono", default: "JetBrains Mono" }),
} as const;

export type ThemeColors = {
  isDark: boolean;
  canvas: string;
  bg: string;
  surface: string;
  elevated: string;
  raised: string;
  dockBg: string;
  dockBorder: string;
  dockActiveBg: string;
  segmentTrack: string;
  border: string;
  borderStrong: string;
  teal: string;
  tealPressed: string;
  tealSoft: string;
  primary: string;
  primaryPressed: string;
  focus: string;
  onPrimary: string;
  chipSelectedBg: string;
  chipSelectedText: string;
  periodActiveBg: string;
  periodActiveText: string;
  navActive: string;
  copper: string;
  copperPressed: string;
  copperSoft: string;
  copperText: string;
  onCopper: string;
  mint: string;
  yellow: string;
  yellowPressed: string;
  yellowSoft: string;
  yellowText: string;
  heroBg: string;
  heroBorder: string;
  dark: string;
  darkLine: string;
  darkTrack: string;
  darkText: string;
  darkCaption: string;
  text: string;
  textSecondary: string;
  caption: string;
  textMuted: string;
  placeholder: string;
  orange: string;
  orangeText: string;
  orangeSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSolid: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  screwInactiveBody: string;
  screwInactiveHead: string;
  screwInactiveSlot: string;
  screwSocket: string;
  batteryFrame: string;
  batteryEmptyBg: string;
  accentViolet: string;
  purple: string;
  grid: string;
  paper: string;
  ink: string;
};

export const colors: ThemeColors = {
  isDark: false,
  // Warm Neutral Paper Light Mode (Modern Precision Workbench)
  canvas: "#F4F5F3",
  bg: "#F4F5F3",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  raised: "#F1F3F2",
  dockBg: "#FFFFFF",
  dockBorder: "rgba(14, 58, 59, 0.09)",
  dockActiveBg: "rgba(14, 58, 59, 0.08)",
  segmentTrack: "#E8EBE8",
  border: "#ECEFED",
  borderStrong: "#D1D6D3",

  // Primary brand: Deep PCB Teal (12.45:1 with #FFFFFF)
  teal: "#0E3A3B",
  tealPressed: "#0A2C2D",
  tealSoft: "#E7F0EF",
  primary: "#0E3A3B",
  primaryPressed: "#0A2C2D",
  focus: "#0E3A3B",
  onPrimary: "#FFFFFF",
  chipSelectedBg: "#0E3A3B",
  chipSelectedText: "#FFFFFF",
  periodActiveBg: "#0E3A3B",
  periodActiveText: "#FFFFFF",
  navActive: "#0E3A3B",

  // Signature accent: Copper Amber
  copper: "#E0892B",
  copperPressed: "#C7751F",
  copperSoft: "#FDF2E5",
  copperText: "#B45309",
  onCopper: "#0B1112",
  mint: "#34D399",

  yellow: "#E0892B",
  yellowPressed: "#C7751F",
  yellowSoft: "#FDF2E5",
  yellowText: "#B45309",

  heroBg: "#0E3A3B",
  heroBorder: "#0E3A3B",
  dark: "#0E3A3B",
  darkLine: "#1E4F50",
  darkTrack: "#214F50",
  darkText: "#FFFFFF",
  darkCaption: "#CFE1DF",

  // Ink hierarchy verified >= 4.5:1 WCAG AA on #FFFFFF and #F4F5F3
  text: "#14181F",
  textSecondary: "#5B6472",
  caption: "#646E7D",
  textMuted: "#646E7D",
  placeholder: "#636D7C",

  orange: "#E0892B",
  orangeText: "#B45309",
  orangeSoft: "#FDF2E5",

  success: "#15803D",
  successSoft: "#ECFDF3",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  danger: "#B91C1C",
  dangerSolid: "#B91C1C",
  dangerSoft: "#FEE2E2",

  info: "#1D4ED8",
  infoSoft: "#EFF6FF",

  screwInactiveBody: "#8894A2",
  screwInactiveHead: "#6F7C8A",
  screwInactiveSlot: "#4A5562",
  screwSocket: "#DCE1E5",
  batteryFrame: "#CFD6D3",
  batteryEmptyBg: "#EBEEEC",

  accentViolet: "#0E3A3B",
  purple: "#0E3A3B",
  grid: "#ECEFED",
  paper: "#FFFFFF",
  ink: "#14181F",
};

export const darkColors: ThemeColors = {
  isDark: true,
  // Dark PCB Workbench palette
  canvas: "#0B1112",
  bg: "#0B1112",
  surface: "#121B1D",
  elevated: "#182427",
  raised: "#182427",
  dockBg: "#1B2B2F",
  dockBorder: "rgba(220, 236, 238, 0.14)",
  dockActiveBg: "rgba(236, 160, 75, 0.15)",
  segmentTrack: "#152022",
  border: "#1F2D30",
  borderStrong: "#2B3D41",

  // Primary CTA uses Copper #ECA04B with #0B1112 text (8.79:1 AA); filter chips use Teal #237A75 (5.11:1 AA)
  teal: "#237A75",
  tealPressed: "#1C635F",
  tealSoft: "rgba(35,122,117,0.18)",
  primary: "#ECA04B",
  primaryPressed: "#D98C36",
  focus: "#ECA04B",
  onPrimary: "#0B1112",
  chipSelectedBg: "#237A75",
  chipSelectedText: "#FFFFFF",
  periodActiveBg: "#34D399",
  periodActiveText: "#0B1112",
  navActive: "#ECA04B",

  copper: "#ECA04B",
  copperPressed: "#D98C36",
  copperSoft: "rgba(236,160,75,0.14)",
  copperText: "#ECA04B",
  onCopper: "#0B1112",
  mint: "#34D399",

  yellow: "#ECA04B",
  yellowPressed: "#D98C36",
  yellowSoft: "rgba(236,160,75,0.14)",
  yellowText: "#ECA04B",

  heroBg: "#112E30",
  heroBorder: "#1E4B4E",
  dark: "#112E30",
  darkLine: "#1E4B4E",
  darkTrack: "#1A3D40",
  darkText: "#EDF1F0",
  darkCaption: "#BBD1CF",

  // Dark ink hierarchy verified >= 5.4:1 WCAG AA on #121B1D and #182427
  text: "#EDF1F0",
  textSecondary: "#9BA8AB",
  caption: "#899A9E",
  textMuted: "#899A9E",
  placeholder: "#7B8C90",

  orange: "#ECA04B",
  orangeText: "#ECA04B",
  orangeSoft: "rgba(236,160,75,0.14)",

  success: "#4ADE80",
  successSoft: "rgba(74,222,128,0.12)",
  warning: "#FBBF24",
  warningSoft: "rgba(251,191,36,0.12)",
  danger: "#F87171",
  dangerSolid: "#DC2626",
  dangerSoft: "rgba(248,113,113,0.14)",

  info: "#60A5FA",
  infoSoft: "rgba(96,165,250,0.14)",

  screwInactiveBody: "#4D5E63",
  screwInactiveHead: "#63777C",
  screwInactiveSlot: "#233034",
  screwSocket: "#1B282B",
  batteryFrame: "#2B3D41",
  batteryEmptyBg: "#182427",

  accentViolet: "#ECA04B",
  purple: "#ECA04B",
  grid: "#1F2D30",
  paper: "#FFFFFF",
  ink: "#14181F",
};

export const highContrastColors: ThemeColors = {
  ...colors,
  canvas: "#FFFFFF",
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  raised: "#EFF1EF",
  dockBg: "#FFFFFF",
  dockBorder: "#14181F",
  dockActiveBg: "rgba(7, 38, 39, 0.12)",
  border: "#596068",
  borderStrong: "#14181F",
  teal: "#072627",
  primary: "#072627",
  chipSelectedBg: "#072627",
  periodActiveBg: "#072627",
  navActive: "#072627",
  heroBg: "#072627",
  heroBorder: "#072627",
  dark: "#072627",
  text: "#000000",
  textSecondary: "#14181F",
  caption: "#2E3540",
  textMuted: "#3E4754",
  placeholder: "#4B5563",
  copperText: "#8C3D04",
  yellowText: "#8C3D04",
  orangeText: "#8C3D04",
  darkCaption: "#E6F2F0",
};

export const highContrastDarkColors: ThemeColors = {
  ...darkColors,
  canvas: "#05090A",
  bg: "#05090A",
  surface: "#0F181A",
  elevated: "#162326",
  raised: "#162326",
  dockBg: "#162326",
  dockBorder: "#9FB3B7",
  dockActiveBg: "rgba(236, 160, 75, 0.22)",
  border: "#5E7478",
  borderStrong: "#9FB3B7",
  text: "#FFFFFF",
  textSecondary: "#D7E2E4",
  caption: "#BFD0D3",
  textMuted: "#BFD0D3",
  placeholder: "#A3B6BA",
  heroBorder: "#4C8D91",
};

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32 } as const;
export const radius = {
  chip: 10,
  field: 14,
  tile: 14,
  row: 18,
  card: 22,
  sheet: 24,
  dock: 28,
  screen: 36,
  pill: 999,
} as const;
export const type = { display: 30, title: 22, subtitle: 16, body: 14, caption: 12, hud: 11 } as const;

export const shadows = {
  card: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  soft: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 1,
  },
  dock: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 14,
  },
  nav: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 14,
  },
} as const;
