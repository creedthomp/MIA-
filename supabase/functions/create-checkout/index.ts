import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { corsHeaders } from "../_shared/cors.ts";
import { CATALOG } from "../_shared/catalog.ts";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2024-06-20",
  httpClient: Stripe.createFetchHttpClient(),
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing authorization header");

    // Identify the caller
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    if (!Deno.env.get("STRIPE_SECRET_KEY")) throw new Error("The shop isn't open yet — check back soon.");

    const { itemId, origin } = await req.json();
    const item = CATALOG[itemId];
    if (!item) throw new Error("Unknown item");
    if (item.bundleOnly) throw new Error("This cup is only sold in the Super Cups bundle");

    // Already owned? Don't let them pay twice. A bundle counts as owned once
    // every item it grants is owned.
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const wanted = item.grants ?? [itemId];
    const { data: existing } = await supabaseAdmin
      .from("entitlements")
      .select("item_id")
      .eq("user_id", user.id)
      .in("item_id", wanted);
    if ((existing?.length ?? 0) >= wanted.length) {
      throw new Error(item.grants ? "You already own everything in this bundle" : "You already own this item");
    }

    const base = (typeof origin === "string" && origin) || Deno.env.get("APP_URL") || "";

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: { name: item.name },
            unit_amount: item.priceCents, // price comes from the server catalog, never the client
          },
          quantity: 1,
        },
      ],
      // Grant is driven by the webhook, using this metadata
      client_reference_id: user.id,
      metadata: { userId: user.id, itemId },
      success_url: `${base}/?purchase=success`,
      cancel_url: `${base}/?purchase=cancel`,
    });

    return new Response(JSON.stringify({ url: session.url }), {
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
