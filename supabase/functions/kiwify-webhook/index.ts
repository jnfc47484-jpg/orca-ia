import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const KIWIFY_API_BASE = "https://public-api.kiwify.com/v1";
const EXPECTED_PRODUCT_PRICE_CENTS = 9700;
const MAX_BODY_BYTES = 1024 * 1024;
const responseHeaders = { "Content-Type": "application/json" };

type KiwifySale = {
  id?: unknown;
  status?: unknown;
  product?: { id?: unknown } | null;
  customer?: { email?: unknown } | null;
  payment?: { charge_amount?: unknown; charge_currency?: unknown } | null;
  approved_date?: unknown;
  refunded_at?: unknown;
};

type KiwifyEvent = {
  order_id?: unknown;
  order_status?: unknown;
  webhook_event_type?: unknown;
};

function respond(message: string, status = 200) {
  return new Response(JSON.stringify({ received: status < 400, message }), {
    status,
    headers: responseHeaders,
  });
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function verifySignature(body: Uint8Array, token: string, signature: string) {
  if (!/^[\da-f]{40}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(token),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signingBody = new Uint8Array(new ArrayBuffer(body.byteLength));
  signingBody.set(body);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, signingBody.buffer));
  const expected = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return constantTimeEqual(expected, signature.toLowerCase());
}

async function readBodyLimited(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > limit) {
      await reader.cancel();
      throw new Error("Request body is too large.");
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function getKiwifySale(
  orderId: string,
  clientId: string,
  clientSecret: string,
  accountId: string,
): Promise<KiwifySale> {
  const tokenResponse = await fetch(`${KIWIFY_API_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret }),
    signal: AbortSignal.timeout(12000),
  });
  if (!tokenResponse.ok) {
    console.error("Kiwify OAuth request failed with status", tokenResponse.status);
    throw new Error("Could not verify the Kiwify API credentials.");
  }

  const tokenPayload: { access_token?: unknown } = await tokenResponse.json();
  if (typeof tokenPayload.access_token !== "string" || !tokenPayload.access_token) {
    throw new Error("Kiwify did not return an API access token.");
  }

  const saleResponse = await fetch(
    `${KIWIFY_API_BASE}/sales/${encodeURIComponent(orderId)}`,
    {
      headers: {
        Authorization: `Bearer ${tokenPayload.access_token}`,
        "x-kiwify-account-id": accountId,
      },
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!saleResponse.ok) {
    console.error("Kiwify sale lookup failed with status", saleResponse.status);
    throw new Error("Could not verify the Kiwify sale.");
  }

  const sale: unknown = await saleResponse.json();
  if (!sale || typeof sale !== "object" || Array.isArray(sale)) {
    throw new Error("Kiwify returned an invalid sale response.");
  }
  return sale as KiwifySale;
}

function getReconciledStatus(event: KiwifyEvent, sale: KiwifySale) {
  const eventType = event.webhook_event_type;
  const orderStatus = event.order_status;
  const saleStatus = sale.status;
  const reversed = sale.refunded_at != null
    || saleStatus === "refunded"
    || saleStatus === "chargedback";

  if (eventType === "order_approved" && orderStatus !== "paid") {
    throw new Error("The Kiwify approval event has an unexpected order status.");
  }
  if (eventType === "order_refunded" && orderStatus !== "refunded") {
    throw new Error("The Kiwify refund event has an unexpected order status.");
  }
  if (eventType === "chargeback" && orderStatus !== "chargedback") {
    throw new Error("The Kiwify chargeback event has an unexpected order status.");
  }

  if (reversed) return "refunded" as const;
  if (saleStatus === "paid" && eventType === "order_approved") return "paid" as const;
  if (eventType === "order_refunded" || eventType === "chargeback") {
    throw new Error("Kiwify has not confirmed the sale reversal yet.");
  }
  if (eventType === "order_approved") {
    throw new Error("Kiwify has not confirmed the payment yet.");
  }
  return null;
}

async function findUserIdByEmail(admin: SupabaseClient, email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  if (
    normalizedEmail.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    throw new Error("The Kiwify sale does not contain a valid customer email.");
  }
  const escapedPattern = normalizedEmail.replace(/[\\%_]/g, "\\$&");
  const { data, error } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", escapedPattern)
    .limit(2);
  if (error) throw error;
  const matches = data ?? [];
  if (matches.length !== 1) {
    throw new Error("A single Orça IA account matching the purchase email was not found.");
  }
  return matches[0].id;
}

async function savePurchase(
  admin: SupabaseClient,
  sale: KiwifySale,
  orderId: string,
  userId: string,
  paymentStatus: "paid" | "refunded",
  amountPaid: number,
) {
  const transactionId = `kiwify:${orderId}`;
  const purchasedAt = typeof sale.approved_date === "string" ? sale.approved_date : null;
  const { data: existing, error: lookupError } = await admin
    .from("purchases")
    .select("id, user_id, payment_status")
    .eq("transaction_id", transactionId)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing && existing.user_id !== userId) {
    throw new Error("The Kiwify order is already associated with a different account.");
  }
  if (existing?.payment_status === "refunded") return;
  if (existing?.payment_status === "paid" && paymentStatus === "paid") return;

  const purchase = {
    user_id: userId,
    amount_paid: amountPaid,
    currency: "brl",
    payment_status: paymentStatus,
    transaction_id: transactionId,
    provider: "kiwify",
    purchased_at: purchasedAt,
  };

  if (existing) {
    const { error } = await admin.from("purchases").update(purchase)
      .eq("id", existing.id);
    if (error) throw error;
    return;
  }
  const { error } = await admin.from("purchases").insert(purchase);
  if (error) throw error;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return respond("Method not allowed.", 405);

  const webhookToken = Deno.env.get("KIWIFY_WEBHOOK_TOKEN");
  const apiClientId = Deno.env.get("KIWIFY_API_CLIENT_ID");
  const apiClientSecret = Deno.env.get("KIWIFY_API_CLIENT_SECRET");
  const accountId = Deno.env.get("KIWIFY_ACCOUNT_ID");
  const productId = Deno.env.get("KIWIFY_PRODUCT_ID");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (
    !webhookToken || !apiClientId || !apiClientSecret || !accountId || !productId
    || !supabaseUrl || !serviceRoleKey
  ) {
    return respond("Webhook is not configured.", 500);
  }

  const signature = new URL(request.url).searchParams.get("signature") ?? "";
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) return respond("Request body is too large.", 413);
  let rawBody: Uint8Array;
  try {
    rawBody = await readBodyLimited(request, MAX_BODY_BYTES);
  } catch {
    return respond("Request body is too large.", 413);
  }
  if (!await verifySignature(rawBody, webhookToken, signature)) {
    return respond("Invalid Kiwify signature.", 401);
  }

  let event: KiwifyEvent;
  try {
    const payload: unknown = JSON.parse(new TextDecoder().decode(rawBody));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return respond("Invalid JSON payload.", 400);
    }
    event = payload as KiwifyEvent;
  } catch {
    return respond("Invalid JSON payload.", 400);
  }

  const eventType = event.webhook_event_type;
  if (
    typeof eventType !== "string"
    || !["order_approved", "order_refunded", "chargeback"].includes(eventType)
  ) {
    return respond("Event ignored.");
  }
  if (
    typeof event.order_id !== "string"
    || !/^[A-Za-z0-9_-]{1,128}$/.test(event.order_id)
  ) {
    return respond("Invalid order ID.", 400);
  }

  try {
    const sale = await getKiwifySale(event.order_id, apiClientId, apiClientSecret, accountId);
    if (
      sale.id !== event.order_id
      || sale.product?.id !== productId
      || sale.payment?.charge_currency !== "BRL"
      || typeof sale.payment?.charge_amount !== "number"
      || !Number.isInteger(sale.payment.charge_amount)
      || sale.payment.charge_amount !== EXPECTED_PRODUCT_PRICE_CENTS
    ) {
      return respond("Kiwify sale does not match the Orça IA Pro product.", 400);
    }

    const paymentStatus = getReconciledStatus(event, sale);
    if (!paymentStatus) return respond("Sale is not paid; no access was granted.");
    if (typeof sale.customer?.email !== "string") {
      throw new Error("The Kiwify sale does not contain a customer email.");
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const userId = await findUserIdByEmail(admin, sale.customer.email);
    await savePurchase(
      admin,
      sale,
      event.order_id,
      userId,
      paymentStatus,
      EXPECTED_PRODUCT_PRICE_CENTS / 100,
    );
    return respond(paymentStatus === "paid" ? "Purchase confirmed." : "Purchase reversal recorded.");
  } catch (error) {
    console.error("Could not process Kiwify webhook:", error);
    return respond("Webhook processing failed.", 500);
  }
});
