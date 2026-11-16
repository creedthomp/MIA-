import { Platform } from "react-native";
import type { AvatarTint } from "@/utils/avatar";
import type { CupColorId, TableStyleId } from "@/utils/tableLook";
import type { SuperCupId } from "@/utils/superCups";

// ─────────────────────────────────────────────────────────────
// MiA! design system v2 — "color-block arcade"
// Single source of truth for color + type. Spec: MiA Design System v2.
//
//   Teal    #1DB6BB   accent — links, active/current turn, focus, truth
//   Magenta #DE1A62   primary CTA + danger — pull it, lie, life lost
//   Amber   #F59F0C   spark — Mia, doubles, rewards
//   Green   #2FB35C   success — won, online
//   Ink     #232222   warm near-black base
//
// Every screen does `const C = COLORS;` at the top, so a palette
// change happens here and nowhere else. Never hardcode a hex.
// ─────────────────────────────────────────────────────────────

export const COLORS = {
  // Surfaces — warm near-blacks
  ink:        "#232222", // the brand black — mono avatars on a light theme
  bg:         "#1b1a1a",
  surface:    "#211f1f",
  surface2:   "#282525",
  elevated:   "#302c2c",
  card:       "#211f1f",
  border:     "#333030",
  borderSoft: "#2a2828",
  edge:       "#333030",

  // Text — warm off-whites
  fg:         "#f5f2ee",
  fgMuted:    "#a8a3a0",
  fgFaint:    "#726d6a",

  // Brand accents — the three color-block players
  accent:     "#1db6bb", // teal — PRIMARY buttons, links, active, current turn, truth
  primary:    "#1db6bb", // teal — alias for primary buttons (reads clearer at call sites)
  onAccent:   "#ffffff", // text on a filled brand button
  secondary:  "#de1a62", // magenta — SECONDARY buttons
  danger:     "#de1a62", // magenta — pull it, lie, life lost, errors
  warn:       "#f59f0c", // amber — Mia, doubles, rewards, spark
  ok:         "#1db6bb", // teal — valid call
  success:    "#2fb35c", // green — won, online, saved
  truth:      "#2fb35c", // green — honest verdict (challenge reveal)
  lie:        "#ef4444", // red — caught-lying verdict (challenge reveal)

  // Felt / table (cool blue-black, distinct from the warm chrome)
  felt:       "#171a1f",
  feltA:      "#20242a",
  feltB:      "#171a1f",
  feltBorder: "#2b2f33",
  feltRing:   "rgba(255,255,255,0.04)",
  rail:       "#15181c",
  railEdge:   "#2b2f33",

  // Room around the table — warm lamp pool over the felt, dark corners
  lamp:       "#fff1d6",
  shadow:     "#000000",
};

// The neon sign under the table — one is picked per game (TableTagline).
// `glow` is the brand color the tube throws; `core` is the near-white tube.
export const NEON_SIGNS: { glow: string; core: string }[] = [
  { glow: COLORS.secondary, core: "#ffc4da" }, // magenta
  { glow: COLORS.accent,    core: "#c8f6f7" }, // teal
  { glow: COLORS.warn,      core: "#ffe6b8" }, // amber
  { glow: COLORS.success,   core: "#c9f5d6" }, // green
];

// Table felts — picked per room (utils/tableLook.ts). The felt is lit by a
// radial gradient: `feltHi` under the lamp, `felt` mid-table, `feltLo` at the
// rail. `ring` is the racetrack line, `print` the slogans/logo printed into
// the felt; `railHi`/`rail` shade the padded rail.
export interface TableColors {
  name: string;
  felt: string;
  feltHi: string;
  feltLo: string;
  ring: string;
  print: string;
  rail: string;
  railHi: string;
  railEdge: string;
}

export const TABLE_STYLES: Record<TableStyleId, TableColors> = {
  poker: {
    name: "Poker felt",
    felt: "#0f5a37", feltHi: "#1a7a4c", feltLo: "#083a23",
    ring: "rgba(255,232,170,0.12)", print: "rgba(255,232,170,0.20)",
    rail: "#24160f", railHi: "#4a2e1f", railEdge: "#5a3a27",
  },
  charcoal: {
    name: "Charcoal",
    felt: COLORS.felt, feltHi: COLORS.feltA, feltLo: "#101216",
    ring: COLORS.feltRing, print: "rgba(255,255,255,0.09)",
    rail: COLORS.rail, railHi: "#23272d", railEdge: COLORS.railEdge,
  },
  burgundy: {
    name: "Burgundy",
    felt: "#5e1422", feltHi: "#7c1f30", feltLo: "#3a0b15",
    ring: "rgba(255,220,200,0.10)", print: "rgba(255,220,200,0.17)",
    rail: "#161212", railHi: "#2c2424", railEdge: "#3a3030",
  },
  navy: {
    name: "Midnight",
    felt: "#122d55", feltHi: "#1c4075", feltLo: "#0a1b36",
    ring: "rgba(200,225,255,0.10)", print: "rgba(200,225,255,0.17)",
    rail: "#11141a", railHi: "#252a33", railEdge: "#323844",
  },
};

// Cup colors — the physical MiA! cups (swatch hexes from miadicegame.com).
// Picked per room; the shop's cup catalog uses the same palette.
export const CUP_COLORS: Record<CupColorId, { name: string; tint: string }> = {
  yellow: { name: "Yellow", tint: "#f2e01c" },
  pink:   { name: "Pink",   tint: "#e8379a" },
  blue:   { name: "Blue",   tint: "#2fa3e6" },
  silver: { name: "Silver", tint: "#9a9ca3" },
  white:  { name: "White",  tint: "#f7f5f2" },
  black:  { name: "Black",  tint: "#1c1c1c" },
};

// Super Cups (utils/superCups.ts) — power-up cups, saturated so they read
// apart from the cosmetic palette above.
export const SUPER_CUP_TINTS: Record<SuperCupId, string> = {
  gold:   "#e8b923",
  green:  "#2fb35c",
  blue:   "#2563eb",
  red:    "#dc2626",
  purple: "#8b3fd9",
  black:  "#111111",
};

// The app ships dark-only. When a light theme lands this becomes a hook on the
// user's setting; every scheme-dependent color already goes through it.
export type ColorScheme = "dark" | "light";
export const SCHEME: ColorScheme = "dark";

// Skull avatar tints — the art is monochrome, so each player picks one of
// these. Keys (AVATAR_TINT_IDS in utils/avatar.ts) are what gets stored on
// profiles.avatar_tint. "mono" is the neutral: bone on dark, ink on light,
// so a neutral skull always reads against the app's surfaces.
export function avatarColor(tint: AvatarTint, scheme: ColorScheme = SCHEME): string {
  switch (tint) {
    case "mono":    return scheme === "light" ? COLORS.ink : COLORS.fg;
    case "teal":    return COLORS.accent;
    case "magenta": return COLORS.secondary;
    case "amber":   return COLORS.warn;
    case "ash":     return COLORS.fgMuted;
  }
}

// ─────────────────────────────────────────────────────────────
// Type — the brand font is Poppins (loaded in app/_layout.tsx via
// @expo-google-fonts/poppins on native, and app/+html.tsx on web).
// Weight is carried by the usual `fontWeight` style prop.
// ─────────────────────────────────────────────────────────────

export const FONT = {
  // Web pulls all weights from the Google Fonts <link> in app/+html.tsx and
  // varies them via `fontWeight`. Native loads Poppins Medium as the single
  // brand family (weight hierarchy on native comes mostly from size).
  brand: Platform.select({
    web: '"Poppins", system-ui, -apple-system, sans-serif',
    default: "Poppins_500Medium",
  }) as string,
  // Kept for anything that wants tabular figures; not currently used.
  mono: Platform.OS === "ios" ? "Courier New" : "monospace",
};
