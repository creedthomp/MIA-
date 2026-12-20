import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { claimRound, getRank, loadTurnRoom, nextSeat, requireTurn } from "../_shared/turns.ts";

// The reveal + verdict card the table watches before the next round opens
// (VERDICT_DELAY_MS + VERDICT_AUTO_MS in app/game/[roomId].tsx). The next
// turn's clock starts after it.
const REVEAL_MS = 5600;

function rollToDeclaration(roll: [number, number]): number {
  return roll[0] * 10 + roll[1];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const { roomId } = (await req.json()) as { roomId: string };
    if (!roomId) throw new Error("Missing roomId");

    // Only the player whose turn it is can pull it — the call and the
    // player who made it come from the server's turn state, not the client
    const room = await loadTurnRoom(supabaseAdmin, roomId);
    await requireTurn(supabaseAdmin, roomId, room, user.id);

    const declared = room.current_declaration;
    const previousUserId = room.previous_turn_user_id;
    if (declared == null || !previousUserId) throw new Error("There's no call to pull");

    // Fetch the current roll — must belong to previousUserId (so not after you rolled)
    const { data: rollRow, error: rollError } = await supabaseAdmin
      .from("current_rolls")
      .select("roll, user_id")
      .eq("room_id", roomId)
      .single();

    if (rollError || !rollRow) throw new Error("No roll found for this room");
    if (rollRow.user_id !== previousUserId) {
      throw new Error("Roll does not belong to the previous player");
    }

    const actualRoll = rollRow.roll as [number, number];
    const actualDeclaration = rollToDeclaration(actualRoll);
    // Honest if the real roll meets or beats the claim (miadicegame.com rules)
    const wasHonest = getRank(actualDeclaration) >= getRank(declared);

    const loserUserId = wasHonest ? user.id : previousUserId;

    // Settle the call before touching lives: a caught bluff hands the cup to
    // the challenger, a wrong challenge passes it on from the challenger
    // (notes.md). After a Blue Cup hand-off the challenger needn't sit next to
    // the bluffer, so name them directly. Only the first of a double-tap (or a
    // challenge racing a timeout or a leave) lands — no one takes two strikes.
    const nextUserId = wasHonest
      ? await nextSeat(supabaseAdmin, roomId, user.id, room.turn_direction)
      : user.id;
    if (!nextUserId) throw new Error("No one to pass the cup to");
    if (!(await claimRound(supabaseAdmin, roomId, room, nextUserId, REVEAL_MS))) {
      throw new Error("This call has already been settled");
    }

    // One strike to whoever loses the challenge — unless they armed a Black Cup
    const { data: shieldRow } = await supabaseAdmin
      .from("super_cup_uses")
      .update({ consumed: true })
      .eq("room_id", roomId)
      .eq("user_id", loserUserId)
      .eq("cup_id", "black")
      .eq("consumed", false)
      .select("cup_id")
      .maybeSingle();

    const shielded = shieldRow != null;
    const livesLost = shielded ? 0 : 1;

    // Fetch current lives for the loser
    const { data: loserRow, error: loserError } = await supabaseAdmin
      .from("room_players")
      .select("lives")
      .eq("room_id", roomId)
      .eq("user_id", loserUserId)
      .single();

    if (loserError || !loserRow) throw new Error("Player not found");

    const newLives = Math.max(0, loserRow.lives - livesLost);
    const isEliminated = newLives === 0;

    // Apply life loss via service role (bypasses client RLS)
    const { error: updateError } = await supabaseAdmin
      .from("room_players")
      .update({ lives: newLives, is_active: !isEliminated })
      .eq("room_id", roomId)
      .eq("user_id", loserUserId)
      .eq("is_active", true); // never revive a player who just left

    if (updateError) throw new Error("Failed to update lives: " + updateError.message);

    // Write life_lost game event for persistence
    if (!shielded) {
      await supabaseAdmin.from("game_events").insert({
        room_id: roomId,
        user_id: loserUserId,
        type: "life_lost",
        payload: { userId: loserUserId, newLives, isEliminated, livesLost },
      });
    }

    // Check if game is over
    const { data: activePlayers } = await supabaseAdmin
      .from("room_players")
      .select("user_id")
      .eq("room_id", roomId)
      .eq("is_active", true);

    let winnerUserId: string | null = null;
    let nextStarterUserId: string | null = null;
    if (activePlayers && activePlayers.length === 1) {
      winnerUserId = activePlayers[0].user_id;

      await supabaseAdmin
        .from("rooms")
        .update({ status: "finished" })
        .eq("id", roomId);

      await supabaseAdmin.from("game_events").insert({
        room_id: roomId,
        user_id: winnerUserId,
        type: "game_over",
        payload: { winnerUserId },
      });
    } else {
      nextStarterUserId = nextUserId;
    }

    return new Response(
      JSON.stringify({
        wasHonest,
        loserUserId,
        livesLost,
        shielded,
        newLives,
        isEliminated,
        revealedRoll: actualRoll,
        declared,
        winnerUserId,
        nextStarterUserId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
