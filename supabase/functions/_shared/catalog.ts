// Server-side source of truth for what's for sale and what it costs.
// The client Shop shows prices for display only — the amount actually
// charged is always read from here, so a tampered client can't change it.

export interface CatalogItem {
  name: string;
  priceCents: number;
  kind: "cup" | "emote" | "supercup" | "bundle";
  bundleOnly?: boolean; // never sold on its own — only through a bundle
  grants?: string[];    // bundles: the item ids a purchase grants
}

// Ids must match SUPER_CUP_IDS in utils/superCups.ts ("supercup_<id>").
const SUPER_CUP_ITEM_IDS = ["gold", "green", "blue", "orange", "purple", "black"].map((id) => `supercup_${id}`);

export const CATALOG: Record<string, CatalogItem> = {
  // Cups
  cup_yellow: { name: "Yellow Cup", priceCents: 100, kind: "cup" },
  cup_pink:   { name: "Pink Cup",   priceCents: 100, kind: "cup" },
  cup_blue:   { name: "Blue Cup",   priceCents: 100, kind: "cup" },
  cup_silver: { name: "Silver Cup", priceCents: 100, kind: "cup" },
  cup_white:  { name: "White Cup",  priceCents: 100, kind: "cup" },

  // Emotes
  emote_royalty: { name: "Royalty Emote",   priceCents: 100, kind: "emote" },
  emote_fire:    { name: "On Fire Emote",   priceCents: 100, kind: "emote" },
  emote_clown:   { name: "Clown Emote",     priceCents: 100, kind: "emote" },
  emote_dead:    { name: "Dead Emote",      priceCents: 100, kind: "emote" },
  emote_cap:     { name: "Cap Emote",       priceCents: 100, kind: "emote" },
  emote_target:  { name: "Called It Emote", priceCents: 100, kind: "emote" },

  // Super Cups — owned permanently; a player may play each one they own once per game, in Super Cups rooms.
  // Gold is bundle-only: it stays a supercup so ownership checks still work.
  supercup_gold:   { name: "Gold Cup — Jackpot",      priceCents: 199, kind: "supercup", bundleOnly: true },
  supercup_green:  { name: "Green Cup — Sure Thing",  priceCents: 199, kind: "supercup" },
  supercup_blue:   { name: "Blue Cup — Hot Potato",   priceCents: 199, kind: "supercup" },
  supercup_orange: { name: "Orange Cup — X-Ray",      priceCents: 199, kind: "supercup" },
  supercup_purple: { name: "Purple Cup — Reverse",    priceCents: 199, kind: "supercup" },
  supercup_black:  { name: "Black Cup — Shield",      priceCents: 199, kind: "supercup" },

  // Bundles
  bundle_supercups: { name: "Super Cups Bundle — all six", priceCents: 600, kind: "bundle", grants: SUPER_CUP_ITEM_IDS },
};
