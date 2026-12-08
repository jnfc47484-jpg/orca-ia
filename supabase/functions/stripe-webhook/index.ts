import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17.7.0";

const corsHeaders = { "Content-Type": "application/json" };

function response(message: string, status = 200) {
  return new Response(JSON.stringify({ received: status < 400, message }), {
    status,
    headers: corsHeaders,
  });
}

async function savePurchase(
  admin: SupabaseClient,
  session: Stripe.Checkout.Session,
  paymentStatus: "pending" | "paid" | "failed",
) {
  const userId = session.metadata?.user_id;
  if (!userId || session.metadata?.product !== "orca_ia_pro") {
    throw new Error("Checkout session is missing valid product metadata.");
  }
  if (session.currency !== "brl" || session.amount_total !== 9700 || session.mode !== "payment") {
    throw new Error("Checkout session amount, currency, or payment mode did not match the product.");
  }

  const transactionId = session.id;
  const paymentIntentId = typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent?.id ?? null;
  const purchase = {
    user_id: userId,
    amount_paid: (session.amount_total ?? 0) / 100,
    currency: session.currency,
    payment_status: paymentStatus,
    transaction_id: transactionId,
    payment_intent_id: paymentIntentId,
    provider: "stripe",
    purchased_at: paymentStatus === "paid" ? new Date().toISOString() : null,
  };

  const { data: existing, error: lookupError } = await admin
    .from("purchases")
    .select("id, user_id, payment_status")
    .eq("transaction_id", transactionId)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing && existing.user_id !== userId) {
    throw new Error("The transaction is already associated with a different account.");
  }
  if (existing) {
    if (existing.payment_status === "refunded" || existing.payment_status === "paid") return;
    const { error } = await admin.from("purchases").update({
      payment_status: paymentStatus,
      purchased_at: purchase.purchased_at,
      payment_intent_id: paymentIntentId,
    }).eq("id", existing.id);
    if (error) throw error;
    return;
  }
  const { error } = await admin.from("purchases").insert(purchase);
  if (error) throw error;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return response("Method not allowed.", 405);

  const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const signature = request.headers.get("stripe-signature");
  if (!stripeSecret || !webhookSecret || !supabaseUrl || !serviceRoleKey || !signature) {
    return response("Webhook is not configured.", 500);
  }

  const rawBody = await request.text();
  const stripe = new Stripe(stripeSecret);
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (error) {
    console.warn("Rejected Stripe webhook signature:", error);
    return response("Invalid Stripe signature.", 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid") {
        await savePurchase(admin, session, "paid");
      } else {
        await savePurchase(admin, session, "pending");
      }
    } else if (event.type === "checkout.session.async_payment_failed") {
      await savePurchase(admin, event.data.object as Stripe.Checkout.Session, "failed");
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      if (charge.amount_refunded >= charge.amount && charge.payment_intent) {
        const transactionId = typeof charge.payment_intent === "string"
          ? charge.payment_intent
          : charge.payment_intent.id;
        const { error } = await admin.from("purchases")
          .update({ payment_status: "refunded" })
          .eq("payment_intent_id", transactionId);
        if (error) throw error;
      }
    }
    return response("Webhook processed.");
  } catch (error) {
    console.error("Could not process Stripe webhook:", error);
    return response("Webhook processing failed.", 500);
  }
});
