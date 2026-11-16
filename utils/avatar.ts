import { SKULL_IDS, SKULLS, type SkullId } from "@/assets/characters/skulls";

// A player's avatar is a skull from the sheet plus a tint. Players choose
// both in Settings (profiles.avatar_skull / avatar_tint); until they do, a
// stable default is derived from the user id so every client agrees.
//
// Pure module — no react-native imports — so game logic and its tests can
// carry an Avatar around. Tint keys map to colors via avatarColor in theme.ts;
// "mono" is the neutral that flips white/black with the app's color scheme.

export const AVATAR_TINT_IDS = ["mono", "teal", "magenta", "amber", "ash"] as const;
export type AvatarTint = (typeof AVATAR_TINT_IDS)[number];

export interface Avatar {
  skull: SkullId;
  tint: AvatarTint;
}

// The profile columns an avatar is resolved from (nullable until chosen)
export interface AvatarSource {
  id: string;
  avatar_skull?: string | null;
  avatar_tint?: string | null;
}

function hashOf(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export function skullForUser(userId: string): SkullId {
  return SKULL_IDS[hashOf(userId) % SKULL_IDS.length];
}

export function tintForUser(userId: string): AvatarTint {
  // Different stride from the skull pick so the two don't move in lockstep
  return AVATAR_TINT_IDS[hashOf(`tint:${userId}`) % AVATAR_TINT_IDS.length];
}

function isSkullId(v: string | null | undefined): v is SkullId {
  return v != null && v in SKULLS;
}

function isTint(v: string | null | undefined): v is AvatarTint {
  return v != null && (AVATAR_TINT_IDS as readonly string[]).includes(v);
}

/** Chosen avatar where set, derived default otherwise. */
export function resolveAvatar(p: AvatarSource): Avatar {
  return {
    skull: isSkullId(p.avatar_skull) ? p.avatar_skull : skullForUser(p.id),
    tint: isTint(p.avatar_tint) ? p.avatar_tint : tintForUser(p.id),
  };
}
