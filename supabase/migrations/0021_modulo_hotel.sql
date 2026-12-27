-- Modulo Hotel / Hostel: quartos e leitos, hospedagens na recepcao, cafe da manha,
-- conta do hospede (consumo) e governanca diaria. Cliente do tipo 'hotel' nao ve proprietario/repasse.

-- 1. Tipo do cliente ---------------------------------------------------------------------------------
alter table public.ah_clientes add column if not exists tipo text not null default 'temporada';
do $$ begin
  alter table public.ah_clientes add constraint ah_clientes_tipo_chk check (tipo in ('temporada', 'hotel'));
exception when duplicate_object then null; end $$;

create or replace function public.meu_acesso()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'cliente_id', c.id,
    'cliente_nome', c.nome,
    'plano', c.plano,
    'tipo', c.tipo,
    'idioma', c.idioma,
    'moeda', c.moeda,
    'fuso', c.fuso,
    'pais', c.pais,
    'master', public.is_master(),
    'papel', case when public.is_master() then 'admin' else m.papel end,
    'blocos', case
      when public.is_master() then array['operacao','comercial','gestao','financeiro','ia']
      when m.papel = 'admin' then c.blocos
      else array(select unnest(c.blocos) intersect select unnest(m.blocos)) end
  )
  from public.ah_clientes c
  left join public.ah_membros m on m.cliente_id = c.id and m.user_id = auth.uid()
  where c.id = public.cliente_atual()
$$;
grant execute on function public.meu_acesso() to authenticated;

-- 2. Configuracao do hotel (uma linha por cliente) ---------------------------------------------------
create table if not exists public.htl_config (
  cliente_id uuid primary key references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  cafe_inicio time not null default '07:00',
  cafe_fim time not null default '10:30',
  cafe_preco_avulso numeric(12,2) not null default 0,
  hora_checkin time not null default '14:00',
  hora_checkout time not null default '11:00',
  atualizado_em timestamptz not null default now()
);

-- 3. Quartos e leitos ---------------------------------------------------------------------------------
create table if not exists public.htl_quartos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,                      -- "101", "Dormitório Misto 6"
  tipo text not null default 'privativo' check (tipo in ('privativo', 'dormitorio')),
  andar text,
  capacidade integer not null default 2,
  diaria numeric(12,2) not null default 0, -- por quarto (privativo) ou por leito (dormitorio)
  cafe_incluso boolean not null default true,
  descricao text,
  ativo boolean not null default true,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.htl_leitos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  quarto_id uuid not null references public.htl_quartos (id) on delete cascade,
  nome text not null,                      -- "Cama 1 (baixo)"
  ordem integer not null default 0,
  ativo boolean not null default true
);
create index if not exists htl_leitos_quarto_idx on public.htl_leitos (quarto_id);

-- 4. Hospedagens (recepcao) ---------------------------------------------------------------------------
create table if not exists public.htl_hospedagens (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  booking_id uuid references public.ch_bookings (id) on delete set null, -- reserva vinda dos canais, quando houver
  quarto_id uuid not null references public.htl_quartos (id) on delete restrict,
  leito_id uuid references public.htl_leitos (id) on delete restrict,    -- so em dormitorio
  hospede text not null,
  documento text,
  telefone text,
  email text,
  pessoas integer not null default 1,
  entrada date not null,
  saida date not null,
  canal text not null default 'balcao',
  status text not null default 'reservada' check (status in ('reservada', 'hospedado', 'finalizada', 'cancelada', 'no_show')),
  cafe_incluso boolean not null default true,
  diaria numeric(12,2) not null default 0,
  observacoes text,
  checkin_em timestamptz,
  checkout_em timestamptz,
  pago boolean not null default false,
  forma_pagamento text,
  created_at timestamptz not null default now(),
  constraint htl_hospedagens_datas check (saida > entrada)
);
create index if not exists htl_hospedagens_periodo_idx on public.htl_hospedagens (cliente_id, entrada, saida);

-- Mesmo quarto privativo (ou mesmo leito) nao pode ter duas hospedagens ativas nas mesmas noites.
create extension if not exists btree_gist;
do $$ begin
  alter table public.htl_hospedagens add constraint htl_hospedagens_sem_sobreposicao
    exclude using gist (
      quarto_id with =,
      (coalesce(leito_id, '00000000-0000-0000-0000-000000000000'::uuid)) with =,
      daterange(entrada, saida, '[)') with &&
    ) where (status in ('reservada', 'hospedado'));
exception when duplicate_object then null; end $$;

-- 5. Conta do hospede ---------------------------------------------------------------------------------
create table if not exists public.htl_itens (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  categoria text not null default 'outros' check (categoria in ('frigobar', 'bar', 'cafe', 'lavanderia', 'passeio', 'outros')),
  preco numeric(12,2) not null default 0,
  ativo boolean not null default true
);

create table if not exists public.htl_consumos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  hospedagem_id uuid not null references public.htl_hospedagens (id) on delete cascade,
  item_id uuid references public.htl_itens (id) on delete set null,
  descricao text not null,
  categoria text not null default 'outros',
  quantidade numeric(10,2) not null default 1,
  valor_unit numeric(12,2) not null default 0,
  lancado_por text,
  created_at timestamptz not null default now()
);
create index if not exists htl_consumos_hosp_idx on public.htl_consumos (hospedagem_id);

-- 6. Cafe da manha (registro de quem tomou / avulso) ------------------------------------------------
create table if not exists public.htl_cafe (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  hospedagem_id uuid not null references public.htl_hospedagens (id) on delete cascade,
  data date not null,
  pessoas integer not null default 1,
  avulso boolean not null default false,  -- nao estava incluso: vira consumo na conta
  created_at timestamptz not null default now(),
  unique (hospedagem_id, data)
);

-- 7. Governanca diaria ---------------------------------------------------------------------------------
create table if not exists public.htl_governanca (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  quarto_id uuid not null references public.htl_quartos (id) on delete cascade,
  data date not null,
  tipo text not null default 'arrumacao' check (tipo in ('arrumacao', 'troca_enxoval', 'saida', 'vistoria')),
  status text not null default 'sujo' check (status in ('sujo', 'limpando', 'limpo', 'inspecionado', 'bloqueado')),
  responsavel text,
  observacao text,
  atualizado_em timestamptz not null default now(),
  unique (quarto_id, data)
);

-- 8. Isolamento por cliente -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['htl_config','htl_quartos','htl_leitos','htl_hospedagens','htl_itens','htl_consumos','htl_cafe','htl_governanca'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': cliente atual', t);
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())', t || ': cliente atual', t);
  end loop;
end $$;
