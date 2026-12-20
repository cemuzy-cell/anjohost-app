-- Anjo Host — modulo Reservas: calendario, precos por dia e reservas.
-- Campos channex_* recebem os ids quando a conexao com a Channex for ativada.
create extension if not exists btree_gist;

create table if not exists public.ch_listings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  base_price numeric(12,2) not null default 0 check (base_price >= 0),
  min_stay integer not null default 1 check (min_stay >= 1),
  max_guests integer,
  currency text not null default 'BRL',
  active boolean not null default true,
  sort_order integer not null default 0,
  channex_property_id text,
  channex_room_type_id text,
  channex_rate_plan_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.ch_rates (
  listing_id uuid not null references public.ch_listings (id) on delete cascade,
  date date not null,
  price numeric(12,2) check (price is null or price >= 0),
  min_stay integer check (min_stay is null or min_stay >= 1),
  closed boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  synced_at timestamptz,
  primary key (listing_id, date)
);

create table if not exists public.ch_bookings (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.ch_listings (id) on delete cascade,
  guest_name text not null,
  guests integer,
  phone text,
  channel text not null default 'direto',
  check_in date not null,
  check_out date not null,
  total numeric(12,2),
  status text not null default 'confirmada' check (status in ('confirmada', 'pendente', 'cancelada')),
  notes text,
  channex_booking_id text unique,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  constraint ch_bookings_datas check (check_out > check_in),
  constraint ch_bookings_sem_sobreposicao exclude using gist (
    listing_id with =, daterange(check_in, check_out) with &&
  ) where (status <> 'cancelada')
);
create index if not exists ch_bookings_listing_datas on public.ch_bookings (listing_id, check_in, check_out);

alter table public.ch_listings enable row level security;
alter table public.ch_rates enable row level security;
alter table public.ch_bookings enable row level security;
drop policy if exists "ch_listings: equipe autenticada" on public.ch_listings;
drop policy if exists "ch_rates: equipe autenticada" on public.ch_rates;
drop policy if exists "ch_bookings: equipe autenticada" on public.ch_bookings;
create policy "ch_listings: equipe autenticada" on public.ch_listings for all to authenticated using (true) with check (true);
create policy "ch_rates: equipe autenticada" on public.ch_rates for all to authenticated using (true) with check (true);
create policy "ch_bookings: equipe autenticada" on public.ch_bookings for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.ch_listings, public.ch_rates, public.ch_bookings to authenticated;
