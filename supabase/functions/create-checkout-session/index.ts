import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17.7.0";

const configuredSiteUrl = Deno.env.get("SITE_URL") ?? "";
const corsHeaders = {
  "Access-Control-Allow-Origin": configuredSiteUrl ? new URL(configuredSiteUrl).origin : "",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const siteUrl = configuredSiteUrl ? new URL(configuredSiteUrl).origin : "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!authorization?.startsWith("Bearer ") || !siteUrl || !supabaseUrl || !anonKey || !stripeSecret) {
    return jsonResponse({ error: "Checkout is not configured or user session is missing." }, 401);
  }

  try {
    const token = authorization.slice("Bearer ".length);
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) return jsonResponse({ error: "A valid signed-in account is required." }, 401);

    const stripe = new Stripe(stripeSecret);
    const checkout = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "brl",
          unit_amount: 9700,
          product_data: {
            name: "Orça IA Pro",
            description: "Pagamento único por acesso vitalício, conforme os termos de uso.",
          },
        },
      }],
      customer_email: user.email,
      client_reference_id: user.id,
      metadata: { user_id: user.id, product: "orca_ia_pro" },
      success_url: `${siteUrl}/?checkout=success`,
      cancel_url: `${siteUrl}/?checkout=cancelled`,
    });

    if (!checkout.url) return jsonResponse({ error: "Stripe did not return a checkout URL." }, 502);
    return jsonResponse({ url: checkout.url });
  } catch (error) {
    console.error("Could not create Stripe Checkout session:", error);
    return jsonResponse({ error: "Could not create checkout session." }, 502);
  }
});
