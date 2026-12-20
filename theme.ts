import { Platform } from "react-native";
import type { AvatarTint } from "@/utils/avatar";
import type { CupColorId, TableStyleId } from "@/utils/tableLook";
import type { SuperCupId } from "@/utils/superCups";

// ─────────────────────────────────────────────────────────────
// MiA! design system v2 — single source of truth for color + type.
//
// Two color profiles, toggled in Settings (and on the landing header):
//   arcade  — the dark "color-block arcade" (default)
//   classic — light paper + ink, matching miadicegame.com
//
// Every screen does `const C = COLORS;` at the top. COLORS is one mutable
// object: applyPalette() copies a palette into it, and the root layout
// remounts the tree (key on the navigator) so every render reads the new
// values. So: read colors at render time — never copy one into a
// module-level constant (`const ACCENT = COLORS.accent` goes stale).
// Never hardcode a hex in a component; add a token here (in BOTH palettes).
// ─────────────────────────────────────────────────────────────

// The table and everything physically on it (felt, dice, speech bubbles)
// look the same in both profiles — it's an object in the room, not chrome.
const ROOM = {
  // Felt / table (cool blue-black, distinct from the warm chrome)
  felt:        "#171a1f",
  feltA:       "#20242a",
  feltB:       "#171a1f",
  feltBorder:  "#2b2f33",
  feltRing:    "rgba(255,255,255,0.04)",
  rail:        "#15181c",
  railEdge:    "#2b2f33",
  // Text and chips drawn on the felt
  onFelt:      "#f2f4f6",
  onFeltMuted: "#a8adb2",
  onFeltFaint: "#8a9096",
  feltSeat:    "#2a2e32", // an empty seat disc on the felt
  feltAccent:  "#1db6bb", // teal drawn ON the felt (turn ring, "your roll") — readable in both profiles
  // Emote speech bubble over a seat
  bubble:      "#f4f4f4",
  onBubble:    "#141414",
  // Room around the table — warm lamp pool over the felt, dark corners
  lamp:        "#fff1d6",
  shadow:      "#000000",
  groundShadow: "rgba(0,0,0,0.35)", // contact shadow under a cup
  logoBadge:   "#ffffff", // the white plate behind the MiA! logo image
};

const ARCADE = {
  ...ROOM,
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
  panel:      "#20242a", // brand panel beside the auth forms

  // Text — warm off-whites
  fg:         "#f5f2ee",
  fgMuted:    "#a8a3a0",
  fgFaint:    "#726d6a",

  // Brand accents — the three color-block players
  accent:     "#1db6bb", // teal — links, active, focus, current turn, active pills
  onAccent:   "#ffffff", // text on a filled accent / secondary / danger / warn
  primary:    "#1db6bb", // filled PRIMARY button (teal here, gold in classic)
  onPrimary:  "#ffffff", // text on a primary button
  onPrimaryMuted: "rgba(255,255,255,0.7)", // secondary line on a primary button
  secondary:  "#de1a62", // magenta — SECONDARY buttons (outline)
  danger:     "#de1a62", // magenta — pull it, lie, life lost, errors
  warn:       "#f59f0c", // amber — Mia, doubles, rewards, spark
  ok:         "#1db6bb", // teal — valid call
  success:    "#2fb35c", // green — won, online, saved
  truth:      "#2fb35c", // green — honest verdict (challenge reveal)
  lie:        "#ef4444", // red — caught-lying verdict (challenge reveal)

  // Tinted fills behind a colored state
  accentTint:  "#0e2b2c", // selected tile / current-turn plate
  successTint: "#0f2010", // "saved" button
  truthTint:   "rgba(47,179,92,0.10)",
  truthLine:   "rgba(47,179,92,0.34)",
  lieTint:     "rgba(239,68,68,0.10)",
  lieLine:     "rgba(239,68,68,0.34)",

  // Controls + overlays
  scrim:       "rgba(0,0,0,0.75)", // modal backdrop
  switchTrack: "#2a2a2a", // Switch, off
  switchThumb: "#f4f4f4",
};

export type Palette = typeof ARCADE;

// miadicegame.com: paper #F5F3EE, paper-dim #EAE6DC, ink #1C1C1C,
// ink-soft #3B3B3B, teal #6CC0C0 / teal-dark #2E8A8C, gold #EDA949 /
// gold-dark #9A6412, pink #DE4883, paper-line rgba(28,28,28,0.14).
// Accents used as TEXT are deepened so they read on paper (>= 4.5:1);
// the primary button is the site's gold with ink text.
const CLASSIC: Palette = {
  ...ROOM,
  ink:        "#1c1c1c",
  bg:         "#f5f3ee", // paper
  surface:    "#fbfaf6", // card on paper
  surface2:   "#eae6dc", // paper-dim
  elevated:   "#ffffff",
  card:       "#fbfaf6",
  border:     "#1c1c1c", // ink borders, like the site
  borderSoft: "rgba(28,28,28,0.14)", // paper-line
  edge:       "#3b3b3b",
  panel:      "#eae6dc", // paper-dim

  fg:         "#1c1c1c", // ink
  fgMuted:    "#3b3b3b", // ink-soft
  fgFaint:    "#6b675f",

  accent:     "#267a7c", // teal, deepened from teal-dark for text on paper
  onAccent:   "#ffffff",
  primary:    "#eda949", // gold — the site's primary button
  onPrimary:  "#1c1c1c",
  onPrimaryMuted: "rgba(28,28,28,0.72)",
  secondary:  "#c23670", // pink, deepened from #DE4883 for text on paper
  danger:     "#c23670",
  warn:       "#9a6412", // gold-dark
  ok:         "#267a7c",
  success:    "#1e7a42",
  truth:      "#1e7a42",
  lie:        "#c42b2b",

  accentTint:  "#d3ecec",
  successTint: "#dcefe2",
  truthTint:   "rgba(30,122,66,0.10)",
  truthLine:   "rgba(30,122,66,0.40)",
  lieTint:     "rgba(196,43,43,0.10)",
  lieLine:     "rgba(196,43,43,0.40)",

  scrim:       "rgba(28,28,28,0.55)",
  switchTrack: "#d6d1c4",
  switchThumb: "#ffffff",
};

export type PaletteId = "arcade" | "classic";
export const PALETTE_IDS: PaletteId[] = ["arcade", "classic"];
export const PALETTE_NAMES: Record<PaletteId, string> = { arcade: "Arcade", classic: "Classic" };
export const PALETTES: Record<PaletteId, Palette> = { arcade: ARCADE, classic: CLASSIC };

// Light or dark — drives the StatusBar and the neutral avatar tint
export type ColorScheme = "dark" | "light";
const PALETTE_SCHEME: Record<PaletteId, ColorScheme> = { arcade: "dark", classic: "light" };

// The live palette. Mutated in place by applyPalette — keep the object identity.
export const COLORS: Palette = { ...ARCADE };
let activePalette: PaletteId = "arcade";

export function applyPalette(id: PaletteId): void {
  Object.assign(COLORS, PALETTES[id]);
  activePalette = id;
}

export function colorScheme(): ColorScheme {
  return PALETTE_SCHEME[activePalette];
}

// The neon sign under the table — one is picked per game (TableTagline).
// `glow` is the brand color the tube throws; `core` is the near-white tube.
// Part of the room, so fixed to the arcade colors — except the lettering on
// the light Classic wall, where a near-white tube can't be read: `coreOnPaper`
// is the same hue, deepened (use neonCore()).
export const NEON_SIGNS: { glow: string; core: string; coreOnPaper: string }[] = [
  { glow: ARCADE.secondary, core: "#ffc4da", coreOnPaper: CLASSIC.secondary }, // magenta
  { glow: ARCADE.accent,    core: "#c8f6f7", coreOnPaper: CLASSIC.accent },    // teal
  { glow: ARCADE.warn,      core: "#ffe6b8", coreOnPaper: CLASSIC.warn },      // amber
  { glow: ARCADE.success,   core: "#c9f5d6", coreOnPaper: CLASSIC.success },   // green
];

export function neonCore(sign: { core: string; coreOnPaper: string }): string {
  return colorScheme() === "light" ? sign.coreOnPaper : sign.core;
}

// Dice — physical objects, same in both profiles (components/game2/Die.tsx
// and the decorative dice on the landing/auth screens).
export const DICE = {
  ivory:         "#f7f6f2",
  ivoryEdge:     "#dcdad2",
  ivoryPip:      "#191b20",
  ivoryShine:    "rgba(255,255,255,0.55)",
  graphite:      "#17181c",
  graphiteEdge:  "#2c2d33",
  graphitePip:   "#e9e7e0",
  graphiteShine: "rgba(255,255,255,0.04)",
};

// Filler silhouettes for seats without a skull (PlayerCharacter) — muted,
// slightly varied so a table of silhouettes reads as distinct people.
export const FILLER_TINTS = ["#9aa0a8", "#8f958c", "#a09488", "#8b90a0", "#8aa098", "#a08b8b"];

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
    felt: ROOM.felt, feltHi: ROOM.feltA, feltLo: "#101216",
    ring: ROOM.feltRing, print: "rgba(255,255,255,0.09)",
    rail: ROOM.rail, railHi: "#23272d", railEdge: ROOM.railEdge,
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
  red:    { name: "Red",    tint: "#c8102e" },
};

// Super Cups (utils/superCups.ts) — power-up cups, saturated so they read
// apart from the cosmetic palette above.
export const SUPER_CUP_TINTS: Record<SuperCupId, string> = {
  gold:   "#e8b923",
  green:  "#2fb35c",
  blue:   "#2563eb",
  orange: "#f2781e",
  purple: "#8b3fd9",
  black:  "#111111",
};

// Skull avatar tints — the art is monochrome, so each player picks one of
// these. Keys (AVATAR_TINT_IDS in utils/avatar.ts) are what gets stored on
// profiles.avatar_tint. "mono" is the neutral: bone on dark, ink on light,
// so a neutral skull always reads against the app's surfaces. `scheme`
// defaults to the active profile; pass one explicitly for a skull drawn on
// a fixed surface (e.g. "dark" for straight onto the felt).
export function avatarColor(tint: AvatarTint, scheme: ColorScheme = colorScheme()): string {
  const P = PALETTES[scheme === "light" ? "classic" : "arcade"];
  switch (tint) {
    case "mono":    return scheme === "light" ? P.ink : P.fg;
    case "teal":    return P.accent;
    case "magenta": return P.secondary;
    case "amber":   return P.warn;
    case "ash":     return scheme === "light" ? P.fgFaint : P.fgMuted;
  }
}

// ─────────────────────────────────────────────────────────────
// Type — the brochure fonts (assets/Mia Brochure V1.PNG):
//   FONT.display — Fredoka, rounded bold. Headings, titles, big numbers,
//                  the wordmark, primary button labels.
//   FONT.brand   — Fira Sans. Body copy and small uppercase labels. Every
//                  file aliases it `const MONO = FONT.brand;`.
// Web loads every weight from WEB_FONTS_URL (below), so `fontWeight` works
// normally. Native loads specific weights via
// @expo-google-fonts in app/_layout.tsx (behind the splash): each constant
// names one family (Fira Sans Regular / Fredoka SemiBold), and the other
// loaded weights (Fira 500/600/700, Fredoka 500/700) let iOS resolve
// `fontWeight` within the family; Android synthesizes bold from the base.
// ─────────────────────────────────────────────────────────────

// Web: every weight of both families. Linked from app/+html.tsx (static
// output) and injected at runtime by app/_layout.tsx (the SPA export ignores
// +html.tsx).
export const WEB_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Fira+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,500&family=Fredoka:wght@400;500;600;700&display=swap";

export const FONT = {
  brand: Platform.select({
    web: '"Fira Sans", system-ui, -apple-system, sans-serif',
    default: "FiraSans_400Regular",
  }) as string,
  display: Platform.select({
    web: '"Fredoka", "Fira Sans", system-ui, sans-serif',
    default: "Fredoka_600SemiBold",
  }) as string,
  // Kept for anything that wants tabular figures; not currently used.
  mono: Platform.OS === "ios" ? "Courier New" : "monospace",
};
