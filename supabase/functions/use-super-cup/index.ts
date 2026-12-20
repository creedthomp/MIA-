import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { loadTurnRoom, placeRoll, requireTurn } from "../_shared/turns.ts";
import { spendSuperCup } from "../_shared/superCups.ts";

// Plays one of the caller's Super Cups (each once per game, utils/superCups.ts), on
// their turn. Blue and Purple change the call itself, so they're played
// through declare-roll instead.
//   gold  — instead of rolling: MiA! or 3-1, 50/50  → { roll }
//   green — instead of rolling: a random double     → { roll }
//   orange — X-ray, before rolling or challenging   → { roll } (the dice under the cup)
//   black — arms a shield; resolve-challenge spends it on the next lost challenge

function die(): number {
  const buf = new Uint8Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] % 6) + 1;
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

    const { roomId, cupId } = (await req.json()) as { roomId: string; cupId: string };
    if (!roomId || !cupId) throw new Error("Missing roomId or cupId");
    if (!["gold", "green", "orange", "black"].includes(cupId)) throw new Error("Play this cup when you call");

    const room = await loadTurnRoom(supabaseAdmin, roomId);
    await requireTurn(supabaseAdmin, roomId, room, user.id);

    const { data: rollRow } = await supabaseAdmin
      .from("current_rolls")
      .select("roll, user_id")
      .eq("room_id", roomId)
      .maybeSingle();

    const hasRolled = rollRow?.user_id === user.id;
    if (cupId !== "black" && hasRolled) throw new Error("You've already rolled this turn");
    if (cupId === "orange" && (room.current_declaration == null || !rollRow)) {
      throw new Error("There's no call to X-ray");
    }

    await spendSuperCup(supabaseAdmin, roomId, room, user.id, cupId);

    let roll: [number, number] | null = null;

    if (cupId === "gold" || cupId === "green") {
      if (cupId === "gold") {
        roll = die() <= 3 ? [2, 1] : [3, 1];
      } else {
        const n = die();
        roll = [n, n];
      }
      await placeRoll(supabaseAdmin, roomId, user.id, roll);
    }

    if (cupId === "orange") roll = rollRow!.roll as [number, number];

    // Roll goes to the caller only — never broadcast
    return new Response(JSON.stringify({ roll }), {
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
