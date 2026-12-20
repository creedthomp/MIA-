import { supabase } from "@/services/supabase";
import { generateRoomCode } from "@/utils/roomCode";
import { isQuickMatch, QUICKMATCH_SECONDS, type RoomType } from "@/utils/roomType";
import { DEFAULT_TABLE_LOOK, randomTableLook, type TableLook } from "@/utils/tableLook";

export async function createRoom(
  userId: string,
  type: RoomType = "private"
): Promise<{ roomId: string | null; code: string | null; error: string | null }> {
  let roomId: string | null = null;
  let code: string | null = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    code = generateRoomCode();
    // Quick-match has no host to choose, so the table is dealt at random
    const look = isQuickMatch(type) ? randomTableLook() : DEFAULT_TABLE_LOOK;
    const { data: room, error: roomError } = await supabase
      .from("rooms")
      .insert({
        code,
        host_id: userId,
        type,
        table_style: look.tableStyle,
        cup_color: look.cupColor,
        super_cups: type === "quickmatch_super",
      })
      .select("id")
      .single();

    if (roomError) {
      if (roomError.code === "23505") continue; // unique violation — retry
      return { roomId: null, code: null, error: roomError.message };
    }

    roomId = room.id;
    break;
  }

  if (!roomId || !code) {
    return { roomId: null, code: null, error: "Failed to generate unique room code" };
  }

  const { error: joinError } = await supabase
    .from("room_players")
    .insert({ room_id: roomId, user_id: userId });

  if (joinError) return { roomId: null, code: null, error: joinError.message };

  return { roomId, code, error: null };
}

// joinByCode's answer: a seat (the lobby, or back to your game), or a game
// that has already started, which you can watch
export interface JoinResult {
  roomId: string | null;
  spectate?: boolean;
  error: string | null;
}

export async function joinByCode(
  code: string,
  userId: string
): Promise<JoinResult> {
  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("id, status, max_players")
    .eq("code", code.toUpperCase().trim())
    .single();

  if (roomError || !room) return { roomId: null, error: "Room not found" };

  // Already in room — back to your seat, even if it's full or has started
  // (the lobby forwards an active room to the game)
  const { data: existing } = await supabase
    .from("room_players")
    .select("id")
    .eq("room_id", room.id)
    .eq("user_id", userId)
    .maybeSingle();

  if (existing && room.status !== "finished") return { roomId: room.id, error: null };
  if (room.status === "active") return { roomId: room.id, spectate: true, error: null };
  if (room.status !== "lobby") return { roomId: null, error: "That game is over" };

  const { count } = await supabase
    .from("room_players")
    .select("*", { count: "exact", head: true })
    .eq("room_id", room.id);

  if (count !== null && count >= (room.max_players ?? 6)) {
    return { roomId: null, error: "Room is full" };
  }

  const { error: joinError } = await supabase
    .from("room_players")
    .insert({ room_id: room.id, user_id: userId });

  if (joinError) return { roomId: null, error: joinError.message };
  return { roomId: room.id, error: null };
}

// Each quick-match type has its own pool — ranked players never land at a
// Super Cups table, or the other way round.
export async function findOrJoinQuickMatch(
  userId: string,
  type: "quickmatch" | "quickmatch_super" = "quickmatch"
): Promise<{ roomId: string | null; error: string | null }> {
  const { data: openRooms } = await supabase
    .from("rooms")
    .select("id, max_players")
    .eq("type", type)
    .eq("status", "lobby")
    .gte("created_at", new Date(Date.now() - QUICKMATCH_SECONDS * 1000).toISOString())
    .order("created_at", { ascending: true })
    .limit(5);

  if (openRooms) {
    for (const candidate of openRooms) {
      // Already waiting at this table (e.g. backed out of its lobby)
      const { data: existing } = await supabase
        .from("room_players")
        .select("id")
        .eq("room_id", candidate.id)
        .eq("user_id", userId)
        .maybeSingle();

      if (existing) return { roomId: candidate.id, error: null };

      const { count } = await supabase
        .from("room_players")
        .select("*", { count: "exact", head: true })
        .eq("room_id", candidate.id);

      if (count !== null && count < (candidate.max_players ?? 6)) {
        const { error } = await supabase
          .from("room_players")
          .insert({ room_id: candidate.id, user_id: userId });

        if (!error) return { roomId: candidate.id, error: null };
        // Race condition (room just filled) — try next candidate
      }
    }
  }

  // No open room found — create one
  const { roomId, error } = await createRoom(userId, type);
  return { roomId, error };
}

// Host-only (RLS): change the room's felt and/or cup
export async function setTableLook(
  roomId: string,
  look: Partial<TableLook>
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("rooms")
    .update({ table_style: look.tableStyle, cup_color: look.cupColor })
    .eq("id", roomId);

  return { error: error?.message ?? null };
}

// Host-only (RLS), private rooms only (CHECK): classic vs Super Cups
export async function setSuperCups(
  roomId: string,
  superCups: boolean
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("rooms")
    .update({ super_cups: superCups })
    .eq("id", roomId);

  return { error: error?.message ?? null };
}

// Give up your lobby seat (RLS: own row, lobby only). Once the game has
// started this deletes nothing — leaving then goes through the game screen.
export async function leaveLobby(
  roomId: string,
  userId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from("room_players")
    .delete()
    .eq("room_id", roomId)
    .eq("user_id", userId);

  return { error: error?.message ?? null };
}

export async function startGame(
  roomId: string
): Promise<{ error: string | null }> {
  // .eq('status', 'lobby') makes this idempotent — only fires if still in lobby
  const { error } = await supabase
    .from("rooms")
    .update({ status: "active" })
    .eq("id", roomId)
    .eq("status", "lobby");

  return { error: error?.message ?? null };
}

// A game counts as live while its turn clock keeps moving. A table everyone
// walked away from stops (no one is left to report the clock), so after this
// long it drops off the hub.
const LIVE_GAME_MS = 10 * 60_000;
// Your own seat stays offered for much longer: if the whole table walked away
// the clock stopped with them, and coming back starts it again
const MY_GAME_MS = 24 * 60 * 60_000;

export interface LiveTable {
  roomId: string;
  type: string;
  players: string[]; // display names, seat order
}

function isRecent(turnStartedAt: string | null, withinMs: number): boolean {
  return turnStartedAt != null && Date.now() - Date.parse(turnStartedAt) < withinMs;
}

// The game you're still playing, if any — to get back to the table after a
// dropped connection or a closed tab
export async function fetchMyLiveGame(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from("room_players")
    .select("room_id, rooms!inner(status, turn_started_at)")
    .eq("user_id", userId)
    .eq("is_active", true)
    .eq("rooms.status", "active");

  const live = (data ?? []).filter((r) => isRecent(r.rooms.turn_started_at, MY_GAME_MS));
  live.sort((a, b) => Date.parse(b.rooms.turn_started_at!) - Date.parse(a.rooms.turn_started_at!));
  return live[0]?.room_id ?? null;
}

// Quick Match games in play right now, to watch. Private rooms aren't listed —
// those are watched by entering their code.
export async function fetchLiveTables(userId: string, limit = 5): Promise<LiveTable[]> {
  const { data: rooms } = await supabase
    .from("rooms")
    .select("id, type, turn_started_at")
    .eq("status", "active")
    .in("type", ["quickmatch", "quickmatch_super"])
    .gte("turn_started_at", new Date(Date.now() - LIVE_GAME_MS).toISOString())
    .order("turn_started_at", { ascending: false })
    .limit(limit + 1);
  if (!rooms?.length) return [];

  const { data: seats } = await supabase
    .from("room_players")
    .select("room_id, user_id, turn_order")
    .in("room_id", rooms.map((r) => r.id))
    .order("turn_order");
  if (!seats) return [];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", [...new Set(seats.map((s) => s.user_id))]);
  const nameOf = (id: string) => profiles?.find((p) => p.id === id)?.display_name ?? "Player";

  return rooms
    .filter((r) => !seats.some((s) => s.room_id === r.id && s.user_id === userId))
    .slice(0, limit)
    .map((r) => ({
      roomId: r.id,
      type: r.type,
      players: seats.filter((s) => s.room_id === r.id).map((s) => nameOf(s.user_id)),
    }));
}
