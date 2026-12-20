import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// Server-side turn authority. rooms.current_turn_user_id / previous_turn_user_id
// / current_declaration / turn_direction are written only here, so a client
// can't roll, call, challenge or play a Super Cup out of turn.

export const TURN_COLUMNS =
  "status, super_cups, current_turn_user_id, previous_turn_user_id, current_declaration, turn_direction, turn_started_at";

// Mirrors utils/turnClock.ts. Run it out and you take a strike (turn-timeout).
export const TURN_SECONDS = 30;

export interface TurnRoom {
  status: string;
  super_cups: boolean;
  current_turn_user_id: string | null;
  previous_turn_user_id: string | null;
  current_declaration: number | null;
  turn_direction: number;
  turn_started_at: string | null;
}

// The turn clock's start, `delayMs` from now (a round that opens after the
// challenge reveal starts its clock once the reveal has played)
export function clockStart(delayMs = 0): string {
  return new Date(Date.now() + delayMs).toISOString();
}

interface Seat {
  user_id: string;
  is_active: boolean;
}

// Mirrors utils/rollHierarchy.ts: normals 31–65 < doubles 11–66 < MiA! (21)
export function getRank(d: number): number {
  if (d === 21) return 1000;
  if (d % 11 === 0) return 100 + d / 11;
  return d;
}

// A real two-dice call: higher die first (21 is MiA!)
export function isRealCall(d: number): boolean {
  const hi = Math.floor(d / 10);
  const lo = d % 10;
  return Number.isInteger(d) && hi >= 1 && hi <= 6 && lo >= 1 && lo <= hi;
}

export async function loadTurnRoom(admin: SupabaseClient, roomId: string): Promise<TurnRoom> {
  const { data: room } = await admin.from("rooms").select(TURN_COLUMNS).eq("id", roomId).single();
  if (!room) throw new Error("Room not found");
  if (room.status !== "active") throw new Error("Game is not active");
  return room as TurnRoom;
}

async function seats(admin: SupabaseClient, roomId: string): Promise<Seat[]> {
  const { data } = await admin
    .from("room_players")
    .select("user_id, is_active")
    .eq("room_id", roomId)
    .order("turn_order");
  return (data ?? []) as Seat[];
}

// Throws unless it's `userId`'s turn. Before the first call, the opener is
// the active seat with the lowest turn_order (initGameTurn's shuffle).
export async function currentTurn(
  admin: SupabaseClient,
  roomId: string,
  room: TurnRoom,
): Promise<string | null> {
  return room.current_turn_user_id
    ?? (await seats(admin, roomId)).find((s) => s.is_active)?.user_id
    ?? null;
}

export async function requireTurn(
  admin: SupabaseClient,
  roomId: string,
  room: TurnRoom,
  userId: string,
): Promise<void> {
  if ((await currentTurn(admin, roomId, room)) !== userId) throw new Error("It's not your turn");
}

// Next active seat after `fromUserId`, going `direction` around the table
export async function nextSeat(
  admin: SupabaseClient,
  roomId: string,
  fromUserId: string,
  direction: number,
): Promise<string | null> {
  const all = await seats(admin, roomId);
  const n = all.length;
  const from = all.findIndex((s) => s.user_id === fromUserId);
  for (let step = 1; step < n; step++) {
    const seat = all[(((from + direction * step) % n) + n) % n];
    if (seat.is_active) return seat.user_id;
  }
  return null;
}

// Fresh round: `starterUserId` opens with no call to beat; old dice are cleared
export async function startRound(
  admin: SupabaseClient,
  roomId: string,
  starterUserId: string,
  clockDelayMs = 0,
): Promise<void> {
  await admin
    .from("rooms")
    .update({
      current_turn_user_id: starterUserId,
      previous_turn_user_id: null,
      current_declaration: null,
      turn_started_at: clockStart(clockDelayMs),
    })
    .eq("id", roomId);
  await admin.from("current_rolls").delete().eq("room_id", roomId);
}

// Compare-and-set on the turn: `fields` only land if the room is still on
// the turn `room` was read with (turn_started_at moves on every hand-off), so
// a double-submit, or a call racing a challenge, a timeout or a leave, can't
// act on a turn that's already over. Returns false if it lost the race.
export async function updateTurn(
  admin: SupabaseClient,
  roomId: string,
  room: TurnRoom,
  fields: Record<string, unknown>,
): Promise<boolean> {
  const q = admin.from("rooms").update(fields).eq("id", roomId).eq("status", "active");
  const { data, error } = await (room.turn_started_at == null
    ? q.is("turn_started_at", null)
    : q.eq("turn_started_at", room.turn_started_at)
  ).select("id").maybeSingle();
  if (error) throw new Error("Failed to pass the turn: " + error.message);
  return data != null;
}

// startRound for a turn that's settled by a challenge or a timeout: only
// the first of racing settlements lands (see updateTurn).
export async function claimRound(
  admin: SupabaseClient,
  roomId: string,
  room: TurnRoom,
  starterUserId: string,
  clockDelayMs: number,
): Promise<boolean> {
  const claimed = await updateTurn(admin, roomId, room, {
    current_turn_user_id: starterUserId,
    previous_turn_user_id: null,
    current_declaration: null,
    turn_started_at: clockStart(clockDelayMs),
  });
  if (claimed) await admin.from("current_rolls").delete().eq("room_id", roomId);
  return claimed;
}

// Puts `userId`'s dice under the cup. Atomic, so two racing rolls (two tabs,
// or a roll and a Gold/Green Cup) can't both land: the loser gets an error.
export async function placeRoll(
  admin: SupabaseClient,
  roomId: string,
  userId: string,
  roll: [number, number],
): Promise<void> {
  // Replace the previous player's dice — but never your own
  const { data: replaced, error } = await admin
    .from("current_rolls")
    .update({ user_id: userId, roll })
    .eq("room_id", roomId)
    .neq("user_id", userId)
    .select("room_id");
  if (error) throw new Error("Failed to save roll: " + error.message);
  if (replaced?.length) return;

  // Empty cup (a fresh round); one row per room, so a second insert fails
  const { error: insertError } = await admin
    .from("current_rolls")
    .insert({ room_id: roomId, user_id: userId, roll });
  if (insertError) {
    throw new Error(
      insertError.code === "23505" ? "You've already rolled this turn" : "Failed to save roll: " + insertError.message,
    );
  }
}
