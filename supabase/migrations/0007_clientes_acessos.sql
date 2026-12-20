-- Clientes (anfitrioes e gestoras), membros, blocos de acesso e isolamento por cliente em todas as tabelas.
-- Cada pessoa trabalha em um "cliente atual" por vez (profiles.cliente_atual_id). A equipe Anjo Host (papel master)
-- pode trocar para qualquer cliente; os demais so para os clientes de que sao membros.

-- 1. Clientes e membros ------------------------------------------------------------------
create table if not exists public.ah_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  documento text,
  email text,
  telefone text,
  cidade text,
  plano text not null default 'operacao' check (plano in ('essencial', 'operacao', 'personalizado', 'interno')),
  blocos text[] not null default '{operacao,comercial,gestao,financeiro}',
  ativo boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists public.ah_membros (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.ah_clientes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel text not null default 'membro' check (papel in ('admin', 'membro')),
  blocos text[] not null default '{operacao}',
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (cliente_id, user_id)
);
create index if not exists ah_membros_user_idx on public.ah_membros (user_id);

alter table public.profiles add column if not exists cliente_atual_id uuid references public.ah_clientes (id) on delete set null;

-- 2. Funcoes de acesso -------------------------------------------------------------------
create or replace function public.is_master(_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _uid and role = 'master')
$$;

/** Cliente em que a pessoa esta trabalhando agora (null se nao tiver acesso a nenhum). */
create or replace function public.cliente_atual()
returns uuid language sql stable security definer set search_path = public as $$
  with escolhido as (
    select p.cliente_atual_id as id from public.profiles p where p.id = auth.uid()
  ), valido as (
    select e.id from escolhido e join public.ah_clientes c on c.id = e.id
    where public.is_master() or (c.ativo and exists (
      select 1 from public.ah_membros m where m.user_id = auth.uid() and m.cliente_id = e.id and m.ativo))
  )
  select coalesce(
    (select id from valido),
    (select m.cliente_id from public.ah_membros m join public.ah_clientes c on c.id = m.cliente_id
      where m.user_id = auth.uid() and m.ativo and c.ativo order by m.created_at limit 1)
  )
$$;

create or replace function public.sou_admin_do_cliente(_cliente uuid default public.cliente_atual())
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_master() or exists (
    select 1 from public.ah_membros m where m.user_id = auth.uid() and m.cliente_id = _cliente and m.papel = 'admin' and m.ativo)
$$;

/** Membro do cliente atual (para ver perfis e papeis da propria equipe). */
create or replace function public.membro_do_cliente_atual(_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ah_membros m where m.user_id = _uid and m.cliente_id = public.cliente_atual())
$$;

/** Troca o cliente em que a pessoa trabalha. */
create or replace function public.trocar_cliente(_cliente uuid)
returns uuid language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_master() or exists (
      select 1 from public.ah_membros m join public.ah_clientes c on c.id = m.cliente_id
      where m.user_id = auth.uid() and m.cliente_id = _cliente and m.ativo and c.ativo)) then
    raise exception 'Sem acesso a este cliente';
  end if;
  update public.profiles set cliente_atual_id = _cliente where id = auth.uid();
  return _cliente;
end $$;

/** O que a pessoa pode abrir no cliente atual. */
create or replace function public.meu_acesso()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'cliente_id', c.id,
    'cliente_nome', c.nome,
    'master', public.is_master(),
    'papel', case when public.is_master() then 'admin' else m.papel end,
    'blocos', case
      when public.is_master() then array['operacao','comercial','gestao','financeiro']
      when m.papel = 'admin' then c.blocos
      else array(select unnest(c.blocos) intersect select unnest(m.blocos)) end
  )
  from public.ah_clientes c
  left join public.ah_membros m on m.cliente_id = c.id and m.user_id = auth.uid()
  where c.id = public.cliente_atual()
$$;

grant execute on function public.is_master(uuid), public.cliente_atual(), public.sou_admin_do_cliente(uuid),
  public.membro_do_cliente_atual(uuid), public.trocar_cliente(uuid), public.meu_acesso() to authenticated;

-- 3. Financeiro do aluguel de temporada ----------------------------------------------------
alter table public.ch_listings add column if not exists taxa_limpeza numeric(12,2) not null default 0;   -- cobrada do hospede por estadia
alter table public.ch_listings add column if not exists custo_limpeza numeric(12,2) not null default 0;  -- paga a equipe por estadia
alter table public.ch_listings add column if not exists taxa_adm_pct numeric(5,2) not null default 20;   -- taxa de administracao sobre a receita liquida
alter table public.ch_listings add column if not exists proprietario text;

create table if not exists public.fin_lancamentos (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.ch_listings (id) on delete set null,
  data date not null,
  tipo text not null check (tipo in ('receita', 'despesa')),
  categoria text not null,
  descricao text,
  valor numeric(12,2) not null check (valor >= 0),
  quem_paga text not null default 'proprietario' check (quem_paga in ('proprietario', 'gestora')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists fin_lancamentos_data_idx on public.fin_lancamentos (data);

create table if not exists public.fin_canais (
  id uuid primary key default gen_random_uuid(),
  canal text not null,
  comissao_pct numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);
alter table public.fin_lancamentos enable row level security;
alter table public.fin_canais enable row level security;
grant select, insert, update, delete on public.fin_lancamentos, public.fin_canais to authenticated;

-- 4. Cliente inicial: a propria operacao Anjo Host, dona de tudo que ja existe ------------------
insert into public.ah_clientes (id, nome, plano, email)
values ('00000000-0000-4000-8000-000000000001', 'Anjo Host', 'interno', 'cemuzy@gmail.com')
on conflict (id) do nothing;

insert into public.ah_membros (cliente_id, user_id, papel, blocos)
select '00000000-0000-4000-8000-000000000001', p.id, 'admin', '{operacao,comercial,gestao,financeiro}'
from public.profiles p where exists (select 1 from auth.users u where u.id = p.id)
on conflict (cliente_id, user_id) do nothing;

update public.profiles set cliente_atual_id = '00000000-0000-4000-8000-000000000001' where cliente_atual_id is null;

-- 5. Isolamento: coluna cliente_id + politica "so o cliente atual" em todas as tabelas de dados --------
do $$
declare r record; p record;
begin
  for r in select c.relname t from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r'
             and c.relname not in ('ah_clientes', 'ah_membros', 'profiles', 'user_roles') loop
    execute format('alter table public.%I add column if not exists cliente_id uuid references public.ah_clientes (id) on delete cascade', r.t);
    execute format('alter table public.%I alter column cliente_id set default public.cliente_atual()', r.t);
    execute format('update public.%I set cliente_id = %L where cliente_id is null', r.t, '00000000-0000-4000-8000-000000000001');
    execute format('create index if not exists %I on public.%I (cliente_id)', r.t || '_cliente_idx', r.t);
    execute format('alter table public.%I enable row level security', r.t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = r.t loop
      execute format('drop policy %I on public.%I', p.policyname, r.t);
    end loop;
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())',
                   r.t || ': cliente atual', r.t);
  end loop;
end $$;

-- canais com comissao padrao por cliente (valores editaveis na tela do Financeiro)
create unique index if not exists fin_canais_cliente_canal_key on public.fin_canais (cliente_id, canal);

-- linhas criadas pelo servidor (webhook da Channex) herdam o cliente do imovel
create or replace function public.cliente_do_imovel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cliente_id is null and new.listing_id is not null then
    select l.cliente_id into new.cliente_id from public.ch_listings l where l.id = new.listing_id;
  end if;
  return new;
end $$;
drop trigger if exists cliente_do_imovel on public.ch_bookings;
create trigger cliente_do_imovel before insert on public.ch_bookings for each row execute function public.cliente_do_imovel();
drop trigger if exists cliente_do_imovel on public.ch_rates;
create trigger cliente_do_imovel before insert on public.ch_rates for each row execute function public.cliente_do_imovel();
drop trigger if exists cliente_do_imovel on public.ch_sync_queue;
create trigger cliente_do_imovel before insert on public.ch_sync_queue for each row execute function public.cliente_do_imovel();

-- 6. Politicas das tabelas de acesso -----------------------------------------------------------
alter table public.ah_clientes enable row level security;
alter table public.ah_membros enable row level security;
grant select, insert, update, delete on public.ah_clientes, public.ah_membros to authenticated;

drop policy if exists "ah_clientes: ver" on public.ah_clientes;
drop policy if exists "ah_clientes: master" on public.ah_clientes;
create policy "ah_clientes: ver" on public.ah_clientes for select to authenticated
  using (public.is_master() or exists (select 1 from public.ah_membros m where m.cliente_id = ah_clientes.id and m.user_id = auth.uid() and m.ativo));
create policy "ah_clientes: master" on public.ah_clientes for all to authenticated
  using (public.is_master()) with check (public.is_master());

drop policy if exists "ah_membros: ver" on public.ah_membros;
drop policy if exists "ah_membros: admin" on public.ah_membros;
create policy "ah_membros: ver" on public.ah_membros for select to authenticated
  using (user_id = auth.uid() or public.sou_admin_do_cliente(cliente_id) or cliente_id = public.cliente_atual());
create policy "ah_membros: admin" on public.ah_membros for all to authenticated
  using (public.sou_admin_do_cliente(cliente_id)) with check (public.sou_admin_do_cliente(cliente_id));

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('profiles', 'user_roles') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
create policy "profiles: ver" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_master() or public.membro_do_cliente_atual(id));
create policy "profiles: editar" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_master() or (public.membro_do_cliente_atual(id) and public.sou_admin_do_cliente()))
  with check (id = auth.uid() or public.is_master() or (public.membro_do_cliente_atual(id) and public.sou_admin_do_cliente()));
create policy "profiles: criar o proprio" on public.profiles for insert to authenticated with check (id = auth.uid());

create policy "user_roles: ver" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_master() or public.membro_do_cliente_atual(user_id));
create policy "user_roles: gerenciar" on public.user_roles for all to authenticated
  using (public.is_master() or (role <> 'master' and public.membro_do_cliente_atual(user_id) and public.sou_admin_do_cliente()))
  with check (public.is_master() or (role <> 'master' and public.membro_do_cliente_atual(user_id) and public.sou_admin_do_cliente()));
