import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export interface StrikeResult {
  newLives: number;
  isEliminated: boolean;
  winnerUserId: string | null; // set when this strike ends the game
}

// One strike to `userId`, logged as `eventType`; ends the game if only one
// player is left. Call after the round is claimed (claimRound), so racing
// settlements can't strike twice.
export async function takeStrike(
  admin: SupabaseClient,
  roomId: string,
  userId: string,
  eventType: string,
  payload: Record<string, unknown> = {},
): Promise<StrikeResult> {
  const { data: row, error } = await admin
    .from("room_players")
    .select("lives")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .single();
  if (error || !row) throw new Error("Player not found");

  const newLives = Math.max(0, row.lives - 1);
  const isEliminated = newLives === 0;

  await admin
    .from("room_players")
    .update({ lives: newLives, is_active: !isEliminated })
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .eq("is_active", true); // never revive a player who just left

  await admin.from("game_events").insert({
    room_id: roomId,
    user_id: userId,
    type: eventType,
    payload: { ...payload, userId, newLives, isEliminated },
  });

  const { data: active } = await admin
    .from("room_players")
    .select("user_id")
    .eq("room_id", roomId)
    .eq("is_active", true);

  let winnerUserId: string | null = null;
  if (active && active.length === 1) {
    winnerUserId = active[0].user_id;
    await admin.from("rooms").update({ status: "finished" }).eq("id", roomId);
    await admin.from("game_events").insert({
      room_id: roomId,
      user_id: winnerUserId,
      type: "game_over",
      payload: { winnerUserId },
    });
  }

  return { newLives, isEliminated, winnerUserId };
}
