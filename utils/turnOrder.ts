import type { Player } from "@/types/game";

// Next active seat after `currentUserId`, going `direction` around the table
// (mirrors nextSeat in supabase/functions/_shared/turns.ts). The current
// player may themselves be out — play still continues from their seat.
export function nextActivePlayer(players: Player[], currentUserId: string, direction = 1): Player {
  const seats = [...players].sort((a, b) => a.turnOrder - b.turnOrder);
  if (!seats.some((p) => p.isActive)) throw new Error("No active players");

  const n = seats.length;
  const from = seats.findIndex((p) => p.userId === currentUserId);
  for (let step = 1; step <= n; step++) {
    const seat = seats[(((from + direction * step) % n) + n) % n];
    if (seat.isActive) return seat;
  }
  throw new Error("No active players");
}

export function isGameOver(players: Player[]): boolean {
  return players.filter((p) => p.isActive).length <= 1;
}

export function getWinner(players: Player[]): Player | null {
  const active = players.filter((p) => p.isActive);
  return active.length === 1 ? active[0] : null;
}
