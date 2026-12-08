import { supabase } from "./supabase.js";

function requireSupabase() {
  if (!supabase) {
    throw new Error("Conexão Supabase não configurada. Consulte o arquivo .env.example.");
  }
  return supabase;
}

async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export async function loadAccountData() {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw new Error(userError.message);
  if (!user) throw new Error("Sua sessão expirou. Entre novamente.");

  const [profile, purchases] = await Promise.all([
    unwrap(client.from("profiles").select("id, full_name, email, plan, access_status, plan_purchased_at, profession, phone, business_name").eq("id", user.id).single()),
    unwrap(client.from("purchases").select("id, amount_paid, currency, payment_status, transaction_id, purchased_at").eq("user_id", user.id).order("purchased_at", { ascending: false })),
  ]);
  if (profile.plan !== "orca_ia_pro" || profile.access_status !== "active") {
    return { user, profile, purchases, clients: [], budgets: [], services: [] };
  }

  const [clients, budgets, services] = await Promise.all([
    unwrap(client.from("clients").select("*").order("created_at", { ascending: false })),
    unwrap(client.from("budgets").select("*, client:clients(name)").order("created_at", { ascending: false })),
    unwrap(client.from("services").select("*").order("created_at", { ascending: false })),
  ]);
  return { user, profile, purchases, clients, budgets, services };
}

export async function createClientRecord(values) {
  const client = requireSupabase();
  return unwrap(client.from("clients").insert({
    name: values.name.trim(),
    phone: values.phone.trim() || null,
    email: values.email.trim() || null,
    address: values.address.trim() || null,
  }).select().single());
}

export async function removeClientRecord(id) {
  return unwrap(requireSupabase().from("clients").delete().eq("id", id));
}

export async function updateClientRecord(id, values) {
  return unwrap(requireSupabase().from("clients").update({
    name: values.name.trim(),
    phone: values.phone.trim() || null,
    email: values.email.trim() || null,
    address: values.address.trim() || null,
  }).eq("id", id).select().single());
}

export async function createServiceRecord(values) {
  return unwrap(requireSupabase().from("services").insert({
    name: values.name.trim(),
    description: values.description.trim() || null,
    unit: values.unit.trim() || "serviço",
    price: values.price === "" ? null : Number(values.price),
  }).select().single());
}

export async function removeServiceRecord(id) {
  return unwrap(requireSupabase().from("services").delete().eq("id", id));
}

export async function updateServiceRecord(id, values) {
  return unwrap(requireSupabase().from("services").update({
    name: values.name.trim(),
    description: values.description.trim() || null,
    unit: values.unit.trim() || "serviço",
    price: values.price === "" ? null : Number(values.price),
  }).eq("id", id).select().single());
}

export async function createBudgetRecord(values) {
  return unwrap(requireSupabase().from("budgets").insert({
    client_id: values.clientId || null,
    client_name: values.clientName || "",
    description: values.description.trim(),
    services: values.services,
    total: values.total,
    status: "draft",
    deadline: values.deadline || null,
    payment_terms: values.paymentTerms || null,
    notes: values.notes || null,
    valid_until: values.validUntil || null,
  }).select().single());
}

export async function updateBudgetStatus(id, status) {
  return unwrap(requireSupabase().from("budgets").update({ status }).eq("id", id).select().single());
}

export async function removeBudgetRecord(id) {
  return unwrap(requireSupabase().from("budgets").delete().eq("id", id));
}

export async function updateAccountProfile(values) {
  return unwrap(requireSupabase().from("profiles").update({
    full_name: values.fullName.trim(),
    profession: values.profession.trim(),
    phone: values.phone.trim() || null,
    business_name: values.businessName.trim() || null,
  }).select("id, full_name, email, plan, access_status, plan_purchased_at, profession, phone, business_name").single());
}
