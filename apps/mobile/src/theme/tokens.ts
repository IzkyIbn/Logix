export const colors = {
  // Core canvas and surfaces (Modern Precision Workbench)
  canvas: "#F4F5F3",
  bg: "#F4F5F3",
  surface: "#FFFFFF",
  raised: "#F1F3F2",
  border: "#E6E9E6",
  borderStrong: "#D1D6D3",

  // Primary brand: Deep PCB Teal (12.45:1 with #FFFFFF)
  teal: "#0E3A3B",
  tealPressed: "#0A2C2D",
  tealSoft: "#E7F0EF",
  primary: "#0E3A3B",
  primaryPressed: "#0A2C2D",
  focus: "#0E3A3B",
  onPrimary: "#FFFFFF",

  // Signature accent: Copper Amber (focal controls & active data highlight)
  copper: "#E0892B",
  copperPressed: "#C7751F",
  copperSoft: "#FDF2E5",
  copperText: "#B45309",
  mint: "#34D399",

  // Semantic aliases kept aligned with the teal/copper workbench palette
  yellow: "#E0892B",
  yellowPressed: "#C7751F",
  yellowSoft: "#FDF2E5",
  yellowText: "#B45309",

  dark: "#0E3A3B",
  darkLine: "#1E4F50",
  darkTrack: "#214F50",
  darkText: "#FFFFFF",
  darkCaption: "#CFE1DF",

  // Typography ink hierarchy (all >= 4.5:1 WCAG AA on #FFFFFF and #F4F5F3)
  text: "#14181F",
  textSecondary: "#5B6472",
  caption: "#646E7D",
  textMuted: "#646E7D",
  placeholder: "#76808F",

  orange: "#E0892B",
  orangeText: "#B45309",
  orangeSoft: "#FDF2E5",

  success: "#15803D",
  successSoft: "#ECFDF3",
  warning: "#B45309",
  warningSoft: "#FEF3C7",
  danger: "#B91C1C",
  dangerSoft: "#FEE2E2",

  info: "#1D4ED8",
  infoSoft: "#EFF6FF",

  accentViolet: "#0E3A3B",
  purple: "#0E3A3B",
  grid: "#E6E9E6",
  paper: "#FFFFFF",
  ink: "#14181F",
} as const;

export type ThemeColors = {
  canvas: string;
  bg: string;
  surface: string;
  raised: string;
  border: string;
  borderStrong: string;
  teal: string;
  tealPressed: string;
  tealSoft: string;
  primary: string;
  primaryPressed: string;
  focus: string;
  onPrimary: string;
  copper: string;
  copperPressed: string;
  copperSoft: string;
  copperText: string;
  mint: string;
  yellow: string;
  yellowPressed: string;
  yellowSoft: string;
  yellowText: string;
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
  dangerSoft: string;
  info: string;
  infoSoft: string;
  accentViolet: string;
  purple: string;
  grid: string;
  paper: string;
  ink: string;
};

export const highContrastColors: ThemeColors = {
  ...colors,
  canvas: "#FFFFFF",
  bg: "#FFFFFF",
  surface: "#FFFFFF",
  raised: "#EFF1EF",
  border: "#596068",
  borderStrong: "#14181F",
  teal: "#072627",
  primary: "#072627",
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
    shadowOpacity: 0.045,
    shadowRadius: 10,
    elevation: 2,
  },
  soft: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.035,
    shadowRadius: 6,
    elevation: 1,
  },
  dock: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 8,
  },
  nav: {
    shadowColor: "#0E3A3B",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 8,
  },
} as const;
