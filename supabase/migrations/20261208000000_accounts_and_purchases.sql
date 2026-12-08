create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  profession text not null default '',
  phone text,
  business_name text,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  phone text,
  email text,
  address text,
  created_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  client_id uuid references public.clients (id) on delete set null,
  client_name text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'awaiting', 'approved', 'rejected')),
  items jsonb not null default '[]'::jsonb,
  total numeric(12, 2) not null default 0 check (total >= 0),
  deadline text,
  payment_terms text,
  notes text,
  valid_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_catalog (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  unit text not null default 'serviço',
  unit_price numeric(12, 2) check (unit_price is null or unit_price >= 0),
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists email text,
  add column if not exists plan text not null default 'free',
  add column if not exists access_status text not null default 'inactive',
  add column if not exists plan_purchased_at timestamptz;

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles
  add constraint profiles_plan_check check (plan in ('free', 'orca_ia_pro'));

alter table public.profiles drop constraint if exists profiles_access_status_check;
alter table public.profiles
  add constraint profiles_access_status_check
  check (access_status in ('inactive', 'active'));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_orca_pro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and plan = 'orca_ia_pro'
      and access_status = 'active'
  );
$$;

revoke all on function public.is_orca_pro() from public, anon;
grant execute on function public.is_orca_pro() to authenticated;

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_paid numeric(10, 2) not null check (amount_paid >= 0),
  currency text not null default 'brl' check (currency = lower(currency)),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  transaction_id text not null unique,
  payment_intent_id text unique,
  provider text not null default 'stripe',
  purchased_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.purchases
  add column if not exists payment_intent_id text unique;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  phone text,
  email text,
  address text,
  created_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  description text,
  unit text not null default 'serviço',
  price numeric(12, 2) check (price is null or price >= 0),
  created_at timestamptz not null default now()
);

insert into public.services (id, user_id, name, unit, price, created_at)
select id, user_id, name, unit, unit_price, created_at
from public.service_catalog
on conflict (id) do nothing;

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  client_id uuid references public.clients (id) on delete set null,
  client_name text not null default '',
  description text not null default '',
  services jsonb not null default '[]'::jsonb,
  total numeric(12, 2) not null default 0 check (total >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'sent', 'awaiting', 'approved', 'rejected')),
  deadline text,
  payment_terms text,
  notes text,
  valid_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.budgets
  add column if not exists client_name text not null default '';

insert into public.budgets (
  id, user_id, client_id, client_name, description, services, total, status,
  deadline, payment_terms, notes, valid_until, created_at, updated_at
)
select
  id, user_id, client_id, coalesce(client_name, ''), coalesce(client_name, ''), items, total, status,
  deadline, payment_terms, notes, valid_until, created_at, updated_at
from public.quotes
on conflict (id) do nothing;

do $$
begin
  if to_regclass('public.quote_reminders') is not null
     and exists (
       select 1 from information_schema.columns
       where table_schema = 'public'
         and table_name = 'quote_reminders'
         and column_name = 'quote_id'
     ) then
    alter table public.quote_reminders rename to quote_reminders_legacy;
  end if;
end;
$$;

create table if not exists public.quote_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  budget_id uuid not null references public.budgets (id) on delete cascade,
  remind_at timestamptz not null,
  message text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

do $$
begin
  if to_regclass('public.quote_reminders_legacy') is not null then
    insert into public.quote_reminders (
      id, user_id, budget_id, remind_at, message, completed_at, created_at
    )
    select legacy.id, legacy.user_id, legacy.quote_id, legacy.remind_at,
           legacy.message, legacy.completed_at, legacy.created_at
    from public.quote_reminders_legacy legacy
    join public.budgets budget on budget.id = legacy.quote_id
    on conflict (id) do nothing;
    drop table public.quote_reminders_legacy;
  end if;
end;
$$;

alter table public.profiles enable row level security;
alter table public.purchases enable row level security;
alter table public.clients enable row level security;
alter table public.services enable row level security;
alter table public.budgets enable row level security;
alter table public.quote_reminders enable row level security;
alter table public.quotes enable row level security;
alter table public.service_catalog enable row level security;

drop policy if exists "Profiles are private to their owner" on public.profiles;
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Clients are private to their owner" on public.clients;
drop policy if exists "Pro users manage their own clients" on public.clients;
create policy "Pro users manage their own clients"
  on public.clients for all to authenticated
  using (user_id = (select auth.uid()) and public.is_orca_pro())
  with check (user_id = (select auth.uid()) and public.is_orca_pro());

drop policy if exists "Quotes are private to their owner" on public.quotes;
drop policy if exists "Quotes are private to their owner" on public.budgets;
drop policy if exists "Pro users manage their own budgets" on public.budgets;
create policy "Pro users manage their own budgets"
  on public.budgets for all to authenticated
  using (user_id = (select auth.uid()) and public.is_orca_pro())
  with check (
    user_id = (select auth.uid())
    and public.is_orca_pro()
    and (
      client_id is null
      or exists (
        select 1 from public.clients
        where clients.id = client_id and clients.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Service catalog is private to its owner" on public.service_catalog;
drop policy if exists "Pro users manage their own services" on public.services;
create policy "Pro users manage their own services"
  on public.services for all to authenticated
  using (user_id = (select auth.uid()) and public.is_orca_pro())
  with check (user_id = (select auth.uid()) and public.is_orca_pro());

drop policy if exists "Reminders are private to their owner" on public.quote_reminders;
drop policy if exists "Pro users manage their own reminders" on public.quote_reminders;
create policy "Pro users manage their own reminders"
  on public.quote_reminders for all to authenticated
  using (user_id = (select auth.uid()) and public.is_orca_pro())
  with check (
    user_id = (select auth.uid())
    and public.is_orca_pro()
    and exists (
      select 1 from public.budgets
      where budgets.id = budget_id and budgets.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can read their own purchases" on public.purchases;
create policy "Users can read their own purchases"
  on public.purchases for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.sync_profile_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.profiles.full_name = '' then excluded.full_name
          else public.profiles.full_name
        end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_or_updated on auth.users;
create trigger on_auth_user_created_or_updated
  after insert or update of email, raw_user_meta_data on auth.users
  for each row execute function public.sync_profile_from_auth_user();

insert into public.profiles (id, full_name, email)
select id, coalesce(raw_user_meta_data ->> 'full_name', ''), email
from auth.users
on conflict (id) do update
  set email = excluded.email,
      full_name = case
        when public.profiles.full_name = '' then excluded.full_name
        else public.profiles.full_name
      end;

create or replace function public.sync_profile_from_purchase()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
begin
  if tg_op = 'DELETE' then
    target_user_id := old.user_id;
  else
    target_user_id := new.user_id;
  end if;

  update public.profiles
  set plan = case when exists (
        select 1 from public.purchases
        where user_id = target_user_id and payment_status = 'paid'
      ) then 'orca_ia_pro' else 'free' end,
      access_status = case when exists (
        select 1 from public.purchases
        where user_id = target_user_id and payment_status = 'paid'
      ) then 'active' else 'inactive' end,
      plan_purchased_at = (
        select min(purchased_at) from public.purchases
        where user_id = target_user_id and payment_status = 'paid'
      ),
      updated_at = now()
  where id = target_user_id;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.protect_purchase_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.payment_status = 'refunded' then
    new.payment_status := 'refunded';
    new.purchased_at := old.purchased_at;
  elsif old.payment_status = 'paid'
        and new.payment_status in ('pending', 'failed') then
    new.payment_status := 'paid';
    new.purchased_at := old.purchased_at;
  end if;
  return new;
end;
$$;

revoke all on function public.sync_profile_from_auth_user() from public, anon, authenticated;
revoke all on function public.sync_profile_from_purchase() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.protect_purchase_status_transition() from public, anon, authenticated;

drop trigger if exists protect_purchase_status on public.purchases;
create trigger protect_purchase_status
  before update of payment_status on public.purchases
  for each row execute function public.protect_purchase_status_transition();

drop trigger if exists on_purchase_status_changed on public.purchases;
create trigger on_purchase_status_changed
  after insert or update of payment_status or delete on public.purchases
  for each row execute function public.sync_profile_from_purchase();

drop trigger if exists set_profile_updated_at on public.profiles;
create trigger set_profile_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_budget_updated_at on public.budgets;
create trigger set_budget_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, profession, phone, business_name, logo_url) on public.profiles to authenticated;

revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;

revoke all on public.clients, public.services, public.budgets, public.quote_reminders from anon, authenticated;
grant select, insert, update, delete on public.clients, public.services, public.budgets, public.quote_reminders to authenticated;
revoke all on public.quotes, public.service_catalog from anon, authenticated;

create index if not exists purchases_user_id_purchased_at_idx on public.purchases (user_id, purchased_at desc);
create index if not exists clients_user_id_created_at_idx on public.clients (user_id, created_at desc);
create index if not exists services_user_id_created_at_idx on public.services (user_id, created_at desc);
create index if not exists budgets_user_id_created_at_idx on public.budgets (user_id, created_at desc);
create index if not exists quote_reminders_user_id_remind_at_idx on public.quote_reminders (user_id, remind_at);
