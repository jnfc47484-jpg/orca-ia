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

create table if not exists public.quote_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  remind_at timestamptz not null,
  message text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.quotes enable row level security;
alter table public.service_catalog enable row level security;
alter table public.quote_reminders enable row level security;

create policy "Profiles are private to their owner"
  on public.profiles for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Clients are private to their owner"
  on public.clients for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Quotes are private to their owner"
  on public.quotes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (
      client_id is null
      or exists (
        select 1 from public.clients
        where clients.id = client_id
          and clients.user_id = (select auth.uid())
      )
    )
  );

create policy "Service catalog is private to its owner"
  on public.service_catalog for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Reminders are private to their owner"
  on public.quote_reminders for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.quotes
      where quotes.id = quote_id
        and quotes.user_id = (select auth.uid())
    )
  );

create index if not exists clients_user_id_idx on public.clients (user_id);
create index if not exists quotes_user_id_created_at_idx on public.quotes (user_id, created_at desc);
create index if not exists service_catalog_user_id_idx on public.service_catalog (user_id);
create index if not exists quote_reminders_user_id_remind_at_idx on public.quote_reminders (user_id, remind_at);
