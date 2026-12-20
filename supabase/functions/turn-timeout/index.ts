import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { TURN_SECONDS, claimRound, currentTurn, loadTurnRoom, nextSeat } from "../_shared/turns.ts";
import { takeStrike } from "../_shared/strike.ts";

// Any player at the table reports a turn whose clock has run out (the player
// on the clock may have walked away, so it can't be left to them). The server
// checks its own clock, gives the slow player a strike and restarts the round
// with the next seat. The caller broadcasts the result.

// Covers the network hop, so an honest report is never early on the server
const SERVER_GRACE_MS = 1000;
// The "ran out of time" notice the table sees before the next round opens
const NOTICE_MS = 1500;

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

    const { data: seat } = await supabaseAdmin
      .from("room_players")
      .select("user_id")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!seat) throw new Error("You're not at this table");

    if (!room.turn_started_at) throw new Error("The turn clock hasn't started");
    const dueAt = Date.parse(room.turn_started_at) + TURN_SECONDS * 1000 + SERVER_GRACE_MS;
    const now = Date.now();
    if (now < dueAt) return json({ retryInMs: dueAt - now });

    const slowUserId = await currentTurn(supabaseAdmin, roomId, room);
    if (!slowUserId) throw new Error("No one is on the clock");

    const next = await nextSeat(supabaseAdmin, roomId, slowUserId, room.turn_direction);
    if (!next) throw new Error("No one to pass the cup to");

    // Lost the race to a call, a challenge or another report — nothing to do
    if (!(await claimRound(supabaseAdmin, roomId, room, next, NOTICE_MS))) {
      return json({ alreadyHandled: true });
    }

    const { newLives, isEliminated, winnerUserId } = await takeStrike(supabaseAdmin, roomId, slowUserId, "timeout");

    return json({
      timedOutUserId: slowUserId,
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
