import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CATALOG } from "./catalog.ts";
import type { TurnRoom } from "./turns.ts";

// Spends one of the caller's Super Cups for this game — each owned cup plays
// once per game. Checks the mode and ownership (owned cups are permanent). Call only after
// the turn and any cup-specific preconditions pass, so a refusal never burns it.
export async function spendSuperCup(
  admin: SupabaseClient,
  roomId: string,
  room: TurnRoom,
  userId: string,
  cupId: string,
): Promise<void> {
  const itemId = `supercup_${cupId}`;
  if (CATALOG[itemId]?.kind !== "supercup") throw new Error("Unknown super cup");
  if (!room.super_cups) throw new Error("Super Cups are off at this table");

  const { data: owned } = await admin
    .from("entitlements")
    .select("id")
    .eq("user_id", userId)
    .eq("item_id", itemId)
    .maybeSingle();
  if (!owned) throw new Error("You don't own this cup");

  // Primary key (room_id, user_id, cup_id) — each cup once per player per game
  const { error } = await admin
    .from("super_cup_uses")
    .insert({ room_id: roomId, user_id: userId, cup_id: cupId, consumed: cupId !== "black" });

  if (error) {
    throw new Error(error.code === "23505" ? `You've already played your ${CATALOG[itemId].name} this game` : error.message);
  }
}
