import * as stylex from "@stylexjs/stylex";
import type { ThemeMode, ThemeOverrides } from "coatx/themes.stylex";

/**
 * Oxide-specific StyleX variables (syntax highlight palette & terminal surface)
 * that complement `coatx/tokens.stylex` (`colors`, `radii`, `fonts`, `shadows`, `motion`).
 */
export const oxideVars = stylex.defineVars({
  chromeBg: "oklch(0.13 0.006 260)",
  termBg: "oklch(0.155 0.008 260)",
  headerBg: "oklch(0.195 0.008 260)",
  gutterBg: "oklch(0 0 0 / 16%)",
  synKw: "#fb923c",
  synTy: "#67e8f9",
  synVar: "#c084fc",
  synFn: "#60a5fa",
  synStr: "#34d399",
  synInterp: "#fbbf24",
  synNum: "#fbbf24",
  synBool: "#f472b6",
  synCmt: "#71717a",
  synOp: "#f97316",
});

export const oxideLightSyntax = stylex.createTheme(oxideVars, {
  chromeBg: "oklch(0.965 0.003 260)",
  termBg: "oklch(0.985 0.002 260)",
  headerBg: "oklch(0.955 0.004 260)",
  gutterBg: "oklch(0 0 0 / 3%)",
  synKw: "#c2410c",
  synTy: "#0e7490",
  synVar: "#7e22ce",
  synFn: "#1d4ed8",
  synStr: "#047857",
  synInterp: "#b45309",
  synNum: "#b45309",
  synBool: "#be185d",
  synCmt: "#6b7280",
  synOp: "#ea580c",
});

export const oxideDarkSyntax = stylex.createTheme(oxideVars, {
  chromeBg: "oklch(0.13 0.006 260)",
  termBg: "oklch(0.155 0.008 260)",
  headerBg: "oklch(0.195 0.008 260)",
  gutterBg: "oklch(0 0 0 / 16%)",
  synKw: "#fb923c",
  synTy: "#67e8f9",
  synVar: "#c084fc",
  synFn: "#60a5fa",
  synStr: "#34d399",
  synInterp: "#fbbf24",
  synNum: "#fbbf24",
  synBool: "#f472b6",
  synCmt: "#71717a",
  synOp: "#f97316",
});

/** Scoped `coatx` token overrides giving Oxide its signature rust/amber accent. */
export function getCoatxOverrides(mode: ThemeMode): ThemeOverrides {
  if (mode === "light") {
    return {
      radius: "0.5rem",
      colors: {
        primary: "oklch(0.62 0.21 38)",
        primaryForeground: "oklch(0.99 0 0)",
        ring: "oklch(0.62 0.21 38)",
        background: "oklch(0.995 0.001 260)",
        card: "oklch(1 0 0)",
        border: "oklch(0.90 0.005 260)",
      },
    };
  }
  return {
    radius: "0.5rem",
    colors: {
      primary: "oklch(0.68 0.19 41)",
      primaryForeground: "oklch(0.13 0.01 41)",
      ring: "oklch(0.68 0.19 41)",
      background: "oklch(0.145 0.008 260)",
      card: "oklch(0.175 0.009 260)",
      cardForeground: "oklch(0.94 0.006 260)",
      foreground: "oklch(0.94 0.006 260)",
      border: "oklch(1 0 0 / 10%)",
      muted: "oklch(0.22 0.01 260)",
      mutedForeground: "oklch(0.66 0.015 260)",
      secondary: "oklch(0.22 0.01 260)",
      secondaryForeground: "oklch(0.92 0.006 260)",
      accent: "oklch(0.25 0.012 260)",
      accentForeground: "oklch(0.95 0.005 260)",
      input: "oklch(1 0 0 / 14%)",
      inputBackground: "oklch(0.20 0.01 260)",
    },
  };
}
