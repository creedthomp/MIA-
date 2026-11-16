// Server-side source of truth for what's for sale and what it costs.
// The client Shop shows prices for display only — the amount actually
// charged is always read from here, so a tampered client can't change it.

export interface CatalogItem {
  name: string;
  priceCents: number;
  kind: "cup" | "emote" | "supercup";
}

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

  // Super Cups — owned permanently; a player may play one per game, in Super Cups rooms.
  // Ids must match SUPER_CUP_IDS in utils/superCups.ts ("supercup_<id>").
  supercup_gold:   { name: "Gold Cup — Jackpot",      priceCents: 199, kind: "supercup" },
  supercup_green:  { name: "Green Cup — Sure Thing",  priceCents: 199, kind: "supercup" },
  supercup_blue:   { name: "Blue Cup — Hot Potato",   priceCents: 199, kind: "supercup" },
  supercup_red:    { name: "Red Cup — X-Ray",         priceCents: 199, kind: "supercup" },
  supercup_purple: { name: "Purple Cup — Reverse",    priceCents: 199, kind: "supercup" },
  supercup_black:  { name: "Black Cup — Shield",      priceCents: 199, kind: "supercup" },
};
