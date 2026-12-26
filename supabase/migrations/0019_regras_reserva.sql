-- Regras de reserva (como na Guesty), tarifas por canal, preço automático, hóspedes da reserva e contrato de reserva direta.

-- 1. Regras por imóvel ---------------------------------------------------------------------------
alter table public.ch_listings add column if not exists hospedes_incluidos integer;                 -- hóspedes já incluídos na diária (vazio = todos)
alter table public.ch_listings add column if not exists valor_hospede_extra numeric(12,2) not null default 0; -- por hóspede acima do incluído, por noite
alter table public.ch_listings add column if not exists max_noites integer;                         -- vazio = sem limite
alter table public.ch_listings add column if not exists sem_checkin smallint[] not null default '{}';  -- dias da semana sem entrada (0 = domingo ... 6 = sábado)
alter table public.ch_listings add column if not exists sem_checkout smallint[] not null default '{}'; -- dias da semana sem saída
alter table public.ch_listings add column if not exists antecedencia_min_dias integer not null default 0; -- reserva direta: antecedência mínima
-- preço automático (agente de precificação)
alter table public.ch_listings add column if not exists preco_auto boolean not null default false;
alter table public.ch_listings add column if not exists preco_auto_min numeric(12,2);
alter table public.ch_listings add column if not exists preco_auto_max numeric(12,2);
alter table public.ch_listings add column if not exists preco_auto_ia boolean not null default false; -- deixa a IA ajustar (plano com IA)

-- 2. Estadia mínima por período e por dia da semana ------------------------------------------------
create table if not exists public.ch_regras_estadia (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  imoveis uuid[] not null default '{}',          -- vazio = todos
  de date,                                       -- vazio = sempre
  ate date,
  dias_semana smallint[] not null default '{}',  -- vazio = todos os dias (dia da chegada)
  min_noites integer not null check (min_noites >= 1),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Tarifa de cada canal na Channex (tarifa derivada com a margem do canal) ------------------------
create table if not exists public.ch_tarifas_canal (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  listing_id uuid not null references public.ch_listings (id) on delete cascade,
  canal text not null,
  markup_pct numeric(6,2) not null default 0,
  channex_rate_plan_id text,
  atualizado_em timestamptz not null default now(),
  unique (listing_id, canal)
);

-- 4. Hóspedes de cada reserva ----------------------------------------------------------------------
create table if not exists public.ch_reserva_hospedes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  booking_id uuid not null references public.ch_bookings (id) on delete cascade,
  nome text not null,
  documento text,
  nascimento date,
  telefone text,
  email text,
  principal boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ch_reserva_hospedes_booking_idx on public.ch_reserva_hospedes (booking_id);
alter table public.ch_bookings add column if not exists documento text;          -- documento do hóspede principal
alter table public.ch_bookings add column if not exists contato_emergencia text; -- nome e telefone
alter table public.ch_bookings add column if not exists idioma text;

-- 5. Modelo de contrato de reserva direta (um por cliente) ------------------------------------------
create table if not exists public.ch_contrato_modelo (
  cliente_id uuid primary key references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  locador_nome text,
  locador_documento text,
  locador_endereco text,
  cidade_foro text,
  clausulas text,               -- texto livre; vazio = modelo padrão do app
  atualizado_em timestamptz not null default now()
);

-- 6. Registro do preço automático ------------------------------------------------------------------
create table if not exists public.ch_preco_auto_log (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade,
  executado_em timestamptz not null default now(),
  imoveis integer not null default 0,
  noites_alteradas integer not null default 0,
  resumo text,
  erro text
);

-- 7. Isolamento por cliente ------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['ch_regras_estadia','ch_tarifas_canal','ch_reserva_hospedes','ch_contrato_modelo','ch_preco_auto_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': cliente atual', t);
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())', t || ': cliente atual', t);
  end loop;
end $$;

-- hóspedes herdam o cliente da reserva
drop trigger if exists ch_reserva_hospedes_cliente on public.ch_reserva_hospedes;
create trigger ch_reserva_hospedes_cliente before insert on public.ch_reserva_hospedes
  for each row execute function public.cliente_da_reserva();

-- 8. Token do agendador (o pg_cron chama o app com este token) ------------------------------------
create table if not exists public.sys_tokens (
  nome text primary key,
  token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  criado_em timestamptz not null default now()
);
alter table public.sys_tokens enable row level security; -- sem política: só a chave de serviço lê
insert into public.sys_tokens (nome) values ('preco_auto') on conflict (nome) do nothing;

-- 9. Agendamento diário do preço automático (06h15 em São Paulo) -----------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('anjo-preco-auto') where exists (select 1 from cron.job where jobname = 'anjo-preco-auto');
select cron.schedule('anjo-preco-auto', '15 9 * * *', $cron$
  select net.http_post(
    url := 'https://app.anjohost.com.br/api/reservas/preco-auto',
    headers := jsonb_build_object('content-type', 'application/json',
                                  'x-sync-token', (select token from public.sys_tokens where nome = 'preco_auto')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);
