import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { clockStart, getRank, isRealCall, loadTurnRoom, nextSeat, requireTurn, updateTurn } from "../_shared/turns.ts";
import { spendSuperCup } from "../_shared/superCups.ts";

// Records the caller's call and passes the turn. The server decides who's
// next; the client broadcasts ROLL_DECLARED with the returned nextUserId.
// Optional Super Cups played as part of the call:
//   blue   — Hot Potato: call without rolling and hand the cup to `nextUserId`
//            (the dice already under the cup become the caller's claim)
//   purple — Reverse: play changes direction after this call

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

    const { roomId, declaration, cupId, nextUserId } = (await req.json()) as {
      roomId: string;
      declaration: number;
      cupId?: "blue" | "purple";
      nextUserId?: string;
    };
    if (!roomId || declaration == null) throw new Error("Missing roomId or declaration");
    if (cupId && cupId !== "blue" && cupId !== "purple") throw new Error("Unknown call cup");

    const room = await loadTurnRoom(supabaseAdmin, roomId);
    await requireTurn(supabaseAdmin, roomId, room, user.id);

    // Every claim must meet or beat the last one
    if (!isRealCall(declaration)) throw new Error("Not a real roll");
    if (room.current_declaration != null && getRank(declaration) < getRank(room.current_declaration)) {
      throw new Error("Your call must meet or beat the last one");
    }

    const { data: rollRow } = await supabaseAdmin
      .from("current_rolls")
      .select("user_id")
      .eq("room_id", roomId)
      .maybeSingle();

    let next: string | null;
    let direction = room.turn_direction;

    if (cupId === "blue") {
      if (room.current_declaration == null || !rollRow || rollRow.user_id === user.id) {
        throw new Error("Hot Potato needs a call under the cup, before you roll");
      }
      const { data: target } = await supabaseAdmin
        .from("room_players")
        .select("is_active")
        .eq("room_id", roomId)
        .eq("user_id", nextUserId ?? "")
        .maybeSingle();
      if (!nextUserId || nextUserId === user.id || !target?.is_active) {
        throw new Error("Pick another player to hand the cup to");
      }

      await spendSuperCup(supabaseAdmin, roomId, room, user.id, "blue");

      // Same dice, new owner: a challenge now tests the passer's claim
      const { error } = await supabaseAdmin
        .from("current_rolls")
        .update({ user_id: user.id })
        .eq("room_id", roomId);
      if (error) throw new Error("Failed to pass the cup: " + error.message);
      next = nextUserId;
    } else {
      if (rollRow?.user_id !== user.id) throw new Error("Roll before you call");
      if (cupId === "purple") {
        await spendSuperCup(supabaseAdmin, roomId, room, user.id, "purple");
        direction = -direction;
      }
      next = await nextSeat(supabaseAdmin, roomId, user.id, direction);
    }

    if (!next) throw new Error("No one to pass the cup to");

    // Lost the race to a timeout, a leave or this same call from another tab
    const passed = await updateTurn(supabaseAdmin, roomId, room, {
      current_turn_user_id: next,
      previous_turn_user_id: user.id,
      current_declaration: declaration,
      turn_direction: direction,
      turn_started_at: clockStart(),
    });
    if (!passed) throw new Error("Your turn is already over");

    return new Response(JSON.stringify({ nextUserId: next }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
