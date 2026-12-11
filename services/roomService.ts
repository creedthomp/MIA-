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

export async function joinByCode(
  code: string,
  userId: string
): Promise<{ roomId: string | null; error: string | null }> {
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
  if (room.status !== "lobby") return { roomId: null, error: "Game has already started" };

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
