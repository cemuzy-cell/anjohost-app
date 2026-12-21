-- Agentes de IA: ocorrencias (plano de acao) e revisoes de anuncio. A precificacao grava direto em ch_rates.

create table if not exists public.ocorrencias (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  booking_id uuid references public.ch_bookings (id) on delete set null,
  listing_id uuid references public.ch_listings (id) on delete set null,
  tipo text not null,
  canal text,
  descricao text not null,
  plano jsonb,
  status text not null default 'aberta' check (status in ('aberta', 'andamento', 'resolvida')),
  notas text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolvida_em timestamptz
);
create index if not exists ocorrencias_data_idx on public.ocorrencias (created_at desc);

create table if not exists public.ia_anuncios (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  listing_id uuid references public.ch_listings (id) on delete set null,
  canal text not null,
  titulo text,
  nota int,
  revisao jsonb not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ia_anuncios_data_idx on public.ia_anuncios (created_at desc);

do $$
declare t text;
begin
  foreach t in array array['ocorrencias','ia_anuncios'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': cliente atual', t);
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())', t || ': cliente atual', t);
  end loop;
end $$;
