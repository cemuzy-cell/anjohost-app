-- Cobranca mensal dos clientes (so a equipe Anjo Host ve e mexe).
alter table public.ah_clientes add column if not exists mensalidade numeric(12,2) not null default 0;
alter table public.ah_clientes add column if not exists dia_vencimento int not null default 10;
do $$ begin
  alter table public.ah_clientes add constraint ah_clientes_dia_vencimento_check check (dia_vencimento between 1 and 28);
exception when duplicate_object then null; end $$;

create table if not exists public.ah_cobrancas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.ah_clientes (id) on delete cascade,
  competencia date not null,                 -- primeiro dia do mes cobrado
  descricao text not null default 'Mensalidade',
  valor numeric(12,2) not null check (valor >= 0),
  vencimento date not null,
  status text not null default 'aberta' check (status in ('aberta', 'paga', 'cancelada')),
  pago_em date,
  forma_pagamento text,
  observacao text,
  created_at timestamptz not null default now(),
  unique (cliente_id, competencia, descricao)
);
create index if not exists ah_cobrancas_competencia_idx on public.ah_cobrancas (competencia);

alter table public.ah_cobrancas enable row level security;
grant select, insert, update, delete on public.ah_cobrancas to authenticated;
drop policy if exists "ah_cobrancas: master" on public.ah_cobrancas;
create policy "ah_cobrancas: master" on public.ah_cobrancas for all to authenticated
  using (public.is_master()) with check (public.is_master());

-- valores mensais de referencia por plano para quem ainda nao tem
update public.ah_clientes set mensalidade = case plano when 'essencial' then 100 when 'operacao' then 200 else mensalidade end
where mensalidade = 0 and plano in ('essencial', 'operacao');
