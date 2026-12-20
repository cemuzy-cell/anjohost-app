-- Operacao de hospedagem: tarefas automaticas, regua de mensagens, taxas, politicas, promocoes, pagamentos,
-- guia do hospede com extras e avaliacoes. Tudo separado por cliente (cliente_id = cliente atual).

-- 1. Reservas e imoveis: campos novos ---------------------------------------------------------
alter table public.ch_bookings add column if not exists email text;
alter table public.ch_bookings add column if not exists hora_entrada text;           -- "15:00"; mais cedo = check-in antecipado
alter table public.ch_bookings add column if not exists hora_saida text;             -- "11:00"; mais tarde = check-out tardio
alter table public.ch_bookings add column if not exists valor_pago numeric(12,2) not null default 0;
alter table public.ch_bookings add column if not exists guia_token uuid not null default gen_random_uuid();
create unique index if not exists ch_bookings_guia_token_key on public.ch_bookings (guia_token);

alter table public.ch_listings add column if not exists hora_entrada_padrao text not null default '15:00';
alter table public.ch_listings add column if not exists hora_saida_padrao text not null default '11:00';
alter table public.ch_listings add column if not exists contrato_fim date;           -- fim do contrato com o proprietario
alter table public.ch_listings add column if not exists politica_id uuid;
alter table public.ch_listings add column if not exists guia jsonb not null default '{}'::jsonb; -- endereco, wifi, regras, chegada, recomendacoes

-- 2. Tarefas -----------------------------------------------------------------------------------
create table if not exists public.op_tarefas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  listing_id uuid references public.ch_listings (id) on delete cascade,
  booking_id uuid references public.ch_bookings (id) on delete cascade,
  tipo text not null default 'limpeza' check (tipo in ('limpeza', 'manutencao', 'vistoria', 'entrega_chaves', 'outro')),
  titulo text not null,
  data date not null,
  inicio_apos text,            -- hora "11:00"
  terminar_ate text,           -- hora "15:00" (ou vazio se nao ha entrada no dia)
  proxima_entrada date,        -- quando o proximo hospede chega
  responsavel uuid references auth.users (id) on delete set null,
  status text not null default 'pendente' check (status in ('pendente', 'em_andamento', 'concluida', 'cancelada')),
  automatica boolean not null default false,
  observacao text,
  created_at timestamptz not null default now(),
  unique (booking_id, tipo)
);
create index if not exists op_tarefas_data_idx on public.op_tarefas (data);

-- cria/atualiza a limpeza de saida de cada reserva confirmada (vale tambem para reservas vindas da Channex)
create or replace function public.tarefa_da_reserva()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  l record;
begin
  select * into l from public.ch_listings where id = new.listing_id;
  if l is null then return new; end if;
  if new.status <> 'confirmada' then
    update public.op_tarefas set status = 'cancelada' where booking_id = new.id and automatica and status = 'pendente';
  else
    insert into public.op_tarefas (cliente_id, listing_id, booking_id, tipo, titulo, data, inicio_apos, automatica)
    values (new.cliente_id, new.listing_id, new.id, 'limpeza', 'Limpeza de saída · ' || coalesce(l.short_name, l.name), new.check_out,
            coalesce(nullif(new.hora_saida, ''), l.hora_saida_padrao), true)
    on conflict (booking_id, tipo) do update set
      data = excluded.data, inicio_apos = excluded.inicio_apos, listing_id = excluded.listing_id,
      status = case when public.op_tarefas.status = 'cancelada' then 'pendente' else public.op_tarefas.status end;
  end if;
  -- recalcula para cada limpeza aberta do imovel quando chega o proximo hospede (e o prazo, se for no mesmo dia)
  update public.op_tarefas t set
    proxima_entrada = x.prox,
    terminar_ate = case when x.prox = t.data then l.hora_entrada_padrao else null end
  from (
    select t2.id, (select min(b.check_in) from public.ch_bookings b
                    where b.listing_id = t2.listing_id and b.status = 'confirmada' and b.check_in >= t2.data
                      and b.id is distinct from t2.booking_id) as prox
    from public.op_tarefas t2
    where t2.listing_id = new.listing_id and t2.tipo = 'limpeza' and t2.status in ('pendente', 'em_andamento')
  ) x
  where t.id = x.id;
  return new;
end $$;
drop trigger if exists tarefa_da_reserva on public.ch_bookings;
create trigger tarefa_da_reserva after insert or update of status, check_in, check_out, listing_id, hora_saida on public.ch_bookings
  for each row execute function public.tarefa_da_reserva();

-- 3. Regua de mensagens -------------------------------------------------------------------------
create table if not exists public.msg_modelos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  gatilho text not null check (gatilho in ('confirmacao', 'antes_entrada', 'dia_entrada', 'durante', 'dia_saida', 'apos_saida')),
  dias int not null default 0,
  hora text not null default '10:00',
  canais text[] not null default '{}',     -- vazio = todos
  imoveis uuid[] not null default '{}',    -- vazio = todos
  texto text not null,
  ativo boolean not null default true,
  ordem int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.msg_envios (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  modelo_id uuid not null references public.msg_modelos (id) on delete cascade,
  booking_id uuid not null references public.ch_bookings (id) on delete cascade,
  status text not null default 'enviada' check (status in ('enviada', 'pulada')),
  enviada_em timestamptz not null default now(),
  enviada_por uuid default auth.uid(),
  unique (modelo_id, booking_id)
);

-- 4. Taxas extras, politicas de cancelamento e promocoes ------------------------------------------
create table if not exists public.fin_taxas_extras (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  cobranca text not null default 'por_estadia' check (cobranca in ('por_estadia', 'por_noite', 'por_hospede_noite', 'percentual')),
  valor numeric(12,2) not null default 0,
  a_partir_hospede int not null default 0,  -- para hospede extra: cobra a partir do N-esimo hospede
  imoveis uuid[] not null default '{}',
  opcional boolean not null default false,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.politicas_cancelamento (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  regras jsonb not null default '[]'::jsonb,   -- [{ "dias_antes": 30, "reembolso_pct": 100 }, ...]
  padrao boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.promocoes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  tipo text not null default 'periodo' check (tipo in ('periodo', 'ultima_hora', 'antecedencia', 'estadia_longa', 'cupom')),
  desconto_pct numeric(5,2) not null default 0,
  de date,
  ate date,
  dias int,           -- ultima_hora: ate N dias antes; antecedencia: N+ dias antes
  min_noites int,
  codigo text,        -- cupom
  imoveis uuid[] not null default '{}',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.fin_canais add column if not exists markup_pct numeric(5,2) not null default 0;

-- 5. Pagamentos do hospede ----------------------------------------------------------------------
create table if not exists public.hosp_pagamentos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  booking_id uuid not null references public.ch_bookings (id) on delete cascade,
  data date not null default current_date,
  valor numeric(12,2) not null check (valor > 0),
  forma text,
  observacao text,
  created_at timestamptz not null default now()
);
create or replace function public.atualiza_valor_pago()
returns trigger language plpgsql security definer set search_path = public as $$
declare b uuid := coalesce(new.booking_id, old.booking_id);
begin
  update public.ch_bookings set valor_pago = coalesce((select sum(valor) from public.hosp_pagamentos where booking_id = b), 0) where id = b;
  return null;
end $$;
drop trigger if exists atualiza_valor_pago on public.hosp_pagamentos;
create trigger atualiza_valor_pago after insert or update or delete on public.hosp_pagamentos
  for each row execute function public.atualiza_valor_pago();

-- 6. Extras (vendas adicionais) e pedidos pelo guia do hospede ------------------------------------
create table if not exists public.hosp_extras (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  descricao text,
  preco numeric(12,2) not null default 0,
  imoveis uuid[] not null default '{}',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.hosp_pedidos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade,
  booking_id uuid not null references public.ch_bookings (id) on delete cascade,
  extra_id uuid references public.hosp_extras (id) on delete set null,
  nome text not null,
  preco numeric(12,2) not null default 0,
  mensagem text,
  status text not null default 'novo' check (status in ('novo', 'aceito', 'recusado', 'pago')),
  created_at timestamptz not null default now()
);

-- 7. Avaliacoes ---------------------------------------------------------------------------------
create table if not exists public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  listing_id uuid references public.ch_listings (id) on delete set null,
  booking_id uuid references public.ch_bookings (id) on delete set null,
  canal text not null default 'airbnb',
  hospede text,
  nota numeric(3,1) not null check (nota >= 0 and nota <= 10),
  escala int not null default 5 check (escala in (5, 10)),
  comentario text,
  resposta text,
  respondida_em timestamptz,
  data date not null default current_date,
  created_at timestamptz not null default now()
);

-- 8. Permissoes e isolamento por cliente para as tabelas novas -------------------------------------
do $$
declare t text;
begin
  foreach t in array array['op_tarefas','msg_modelos','msg_envios','fin_taxas_extras','politicas_cancelamento','promocoes',
                           'hosp_pagamentos','hosp_extras','hosp_pedidos','avaliacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I alter column cliente_id set default public.cliente_atual()', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': cliente atual', t);
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())', t || ': cliente atual', t);
  end loop;
end $$;

-- linhas que dependem de reserva herdam o cliente dela
create or replace function public.cliente_da_reserva()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cliente_id is null and new.booking_id is not null then
    select b.cliente_id into new.cliente_id from public.ch_bookings b where b.id = new.booking_id;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['msg_envios','hosp_pagamentos','hosp_pedidos'] loop
    execute format('drop trigger if exists cliente_da_reserva on public.%I', t);
    execute format('create trigger cliente_da_reserva before insert on public.%I for each row execute function public.cliente_da_reserva()', t);
  end loop;
end $$;

-- 9. Reservas ja existentes ganham a tarefa de limpeza
update public.ch_bookings set status = status where status = 'confirmada';
