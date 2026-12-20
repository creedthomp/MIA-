// Table talk — lines from the MiA! rules sheet / miadicegame.com.
// Lit on the neon sign by the table each game (TableSideSign, or
// TableTagline where the screen has no room beside the table).
export const TABLE_LINES = [
  "The dice never lie.",
  "The players, however, are under no such obligation.",
  "Truth is optional. Nerve is not.",
  "Rewards patience. Punishes greed.",
  "Someone, eventually, is lying.",
];

// Stable 32-bit hash (FNV-1a) — same seed, same pick on every client
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// The line and color for a sign, from `seed` (the room id). Signs with
// different offsets at the same table get different lines and colors.
export function pickTableLine(seed: string, offset = 0): { line: string; colorIndex: number } {
  const h = hash(seed);
  return {
    line: TABLE_LINES[(h + offset) % TABLE_LINES.length],
    colorIndex: Math.floor(h / TABLE_LINES.length) + offset,
  };
}
