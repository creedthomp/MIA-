import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { claimRound, getRank, loadTurnRoom, nextSeat, requireTurn } from "../_shared/turns.ts";
import { takeStrike } from "../_shared/strike.ts";

// You rolled under the call and own up instead of bluffing: your dice are
// shown, you take a strike, and the next seat opens a fresh round. The
// caller broadcasts the result.

// The "rolled under" notice the table sees before the next round opens
const NOTICE_MS = 2500;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    const room = await loadTurnRoom(supabaseAdmin, roomId);
    await requireTurn(supabaseAdmin, roomId, room, user.id);

    const declared = room.current_declaration;
    if (declared == null) throw new Error("There's no call to beat");

    const { data: rollRow } = await supabaseAdmin
      .from("current_rolls")
      .select("roll, user_id")
      .eq("room_id", roomId)
      .maybeSingle();
    if (rollRow?.user_id !== user.id) throw new Error("Roll before you call");

    const roll = rollRow.roll as [number, number];
    if (getRank(roll[0] * 10 + roll[1]) >= getRank(declared)) {
      throw new Error("Your roll beats the call — call it");
    }

    const next = await nextSeat(supabaseAdmin, roomId, user.id, room.turn_direction);
    if (!next) throw new Error("No one to pass the cup to");

    // Lost the race to a timeout, a leave or a double-tap
    if (!(await claimRound(supabaseAdmin, roomId, room, next, NOTICE_MS))) {
      throw new Error("Your turn is already over");
    }

    const { newLives, isEliminated, winnerUserId } = await takeStrike(
      supabaseAdmin, roomId, user.id, "conceded", { roll, declared },
    );

    return json({
      roll,
      declared,
      newLives,
      isEliminated,
      winnerUserId,
      nextStarterUserId: winnerUserId ? null : next,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return json({ error: message }, 400);
  }
});
