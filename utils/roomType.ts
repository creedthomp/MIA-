// What kind of game a room is. Stored in rooms.type and never changed by
// clients once the room exists, so a game's mode can't be switched mid-lobby.
//   private           code-only; the host picks Classic or Super Cups. Unranked.
//   quickmatch        random table, Classic. The ONLY ranked game.
//   quickmatch_super  random table, Super Cups on. Unranked.
export type RoomType = "private" | "quickmatch" | "quickmatch_super";

// A quick-match lobby auto-starts this long after it opens; older open
// lobbies are abandoned and must not be matched into
export const QUICKMATCH_SECONDS = 120;

export function isQuickMatch(type: string): boolean {
  return type === "quickmatch" || type === "quickmatch_super";
}

// Mirrors finalize-ranked-match, which only ever scores type = 'quickmatch'
export function isRanked(type: string): boolean {
  return type === "quickmatch";
}
