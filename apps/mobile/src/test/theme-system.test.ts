import { describe, expect, it } from "@jest/globals";
import { computeRevealEndRadius } from "@/components/logix/theme-reveal-overlay";
import {
  resolveColorScheme,
  selectThemePalette,
} from "@/lib/accessibility-context";
import {
  colors,
  darkColors,
  fonts,
  highContrastColors,
  highContrastDarkColors,
} from "@/theme/tokens";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

describe("Dual-theme system and WCAG AA contrast", () => {
  it("resolves theme mode accurately against system preference", () => {
    expect(resolveColorScheme("system", "dark")).toBe("dark");
    expect(resolveColorScheme("system", "light")).toBe("light");
    expect(resolveColorScheme("system", null)).toBe("light");
    expect(resolveColorScheme("light", "dark")).toBe("light");
    expect(resolveColorScheme("dark", "light")).toBe("dark");
  });

  it("selects all four light/dark and high-contrast palettes", () => {
    expect(selectThemePalette("light", false)).toBe(colors);
    expect(selectThemePalette("light", true)).toBe(highContrastColors);
    expect(selectThemePalette("dark", false)).toBe(darkColors);
    expect(selectThemePalette("dark", true)).toBe(highContrastDarkColors);
    expect(colors.isDark).toBe(false);
    expect(darkColors.isDark).toBe(true);
  });

  it("computes Circular Reveal radius to reach the farthest viewport corner", () => {
    expect(computeRevealEndRadius(0, 0, 390, 844)).toBeCloseTo(Math.hypot(390, 844), 3);
    expect(computeRevealEndRadius(390, 844, 390, 844)).toBeCloseTo(Math.hypot(390, 844), 3);
    expect(computeRevealEndRadius(195, 422, 390, 844)).toBeCloseTo(Math.hypot(195, 422), 3);
    expect(computeRevealEndRadius(320, 680, 390, 844)).toBeCloseTo(Math.hypot(320, 680), 3);
  });

  it("bundles Albert Sans for UI text and JetBrains Mono for technical codes", () => {
    expect(fonts.regular).toMatch(/Albert/i);
    expect(fonts.bold).toMatch(/Albert/i);
    expect(fonts.mono).toMatch(/JetBrains/i);
  });

  it("meets WCAG AA >= 4.5:1 text contrast across light and dark palettes", () => {
    for (const palette of [colors, darkColors, highContrastColors, highContrastDarkColors]) {
      expect(contrastRatio(palette.text, palette.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.text, palette.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.textSecondary, palette.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.caption, palette.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.caption, palette.elevated)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.caption, palette.dockBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.navActive, palette.dockBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.onPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.onCopper, palette.copper)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.chipSelectedText, palette.chipSelectedBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.periodActiveText, palette.periodActiveBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.darkText, palette.heroBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.darkCaption, palette.heroBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio("#FFFFFF", palette.dangerSolid)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.copperText, palette.copperSoft.startsWith("#") ? palette.copperSoft : palette.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
