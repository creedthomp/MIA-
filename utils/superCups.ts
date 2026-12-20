// Super Cups: purchasable one-shot powers. Owned permanently once bought; a
// player may play EACH cup they own once per game, on their own turn, only in rooms with Super
// Cups mode on (rooms.super_cups).
// Ownership is the entitlement "supercup_<id>"; the server-side twin of this
// list is supabase/functions/_shared/catalog.ts. Tints live in theme.ts.

export const SUPER_CUP_IDS = ["gold", "green", "blue", "orange", "purple", "black"] as const;

export type SuperCupId = (typeof SUPER_CUP_IDS)[number];

export interface SuperCupInfo {
  name: string;  // "Gold Cup"
  title: string; // "Jackpot"
  blurb: string; // what it does, one line
}

export const SUPER_CUPS: Record<SuperCupId, SuperCupInfo> = {
  gold:   { name: "Gold Cup",   title: "Jackpot",    blurb: "Your roll is a coin flip: MiA! or 3-1." },
  green:  { name: "Green Cup",  title: "Sure Thing", blurb: "Roll a guaranteed random double." },
  blue:   { name: "Blue Cup",   title: "Hot Potato", blurb: "Don't roll. Call it and hand the cup to anyone." },
  orange: { name: "Orange Cup", title: "X-Ray",      blurb: "Secretly look under the cup before you decide." },
  purple: { name: "Purple Cup", title: "Reverse",    blurb: "After your call, play changes direction." },
  black:  { name: "Black Cup",  title: "Shield",     blurb: "Arm it on your turn. The next challenge you lose costs no strike." },
};

// Gold is never sold alone — only in the all-six bundle (catalog.ts bundleOnly)
export const BUNDLE_ONLY_SUPER_CUPS: readonly SuperCupId[] = ["gold"];

// Catalog id of the bundle that grants all six (catalog.ts bundle_supercups)
export const SUPER_CUP_BUNDLE_ID = "bundle_supercups";

export function superCupItemId(id: SuperCupId): string {
  return `supercup_${id}`;
}

// Entitlement item ids → the super cups owned, in catalog order
export function ownedSuperCups(entitlements: Set<string>): SuperCupId[] {
  return SUPER_CUP_IDS.filter((id) => entitlements.has(superCupItemId(id)));
}

// The bundle shows as owned once all six are owned (bought or promo)
export function ownsAllSuperCups(entitlements: Set<string>): boolean {
  return ownedSuperCups(entitlements).length === SUPER_CUP_IDS.length;
}
