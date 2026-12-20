-- Agente de IA para respostas aos hospedes: configuracao, base de conhecimento e historico.

create table if not exists public.ia_agente (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null default 'Anjo',
  tom text not null default 'acolhedor' check (tom in ('acolhedor', 'formal', 'descontraido', 'objetivo')),
  assinatura text,
  instrucoes text,             -- orientacoes gerais da gestora para o agente
  liberar_acesso_no_dia boolean not null default true, -- pode citar instrucoes de acesso no dia da entrada
  updated_at timestamptz not null default now(),
  unique (cliente_id)
);

create table if not exists public.ia_conhecimento (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  listing_id uuid references public.ch_listings (id) on delete cascade, -- vazio = vale para todos os imoveis
  pergunta text not null,
  resposta text not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.ia_respostas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  booking_id uuid references public.ch_bookings (id) on delete set null,
  listing_id uuid references public.ch_listings (id) on delete set null,
  mensagem text not null,
  sugestoes jsonb not null default '[]',
  observacao text,
  urgencia text check (urgencia in ('nenhuma', 'baixa', 'alta')),
  sentimento text check (sentimento in ('positivo', 'neutro', 'negativo')),
  assunto text,
  escolhida int,
  avaliacao text check (avaliacao in ('boa', 'ruim')),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ia_respostas_data_idx on public.ia_respostas (created_at desc);

do $$
declare t text;
begin
  foreach t in array array['ia_agente','ia_conhecimento','ia_respostas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index if not exists %I on public.%I (cliente_id)', t || '_cliente_idx', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': cliente atual', t);
    execute format('create policy %I on public.%I for all to authenticated using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual())', t || ': cliente atual', t);
  end loop;
end $$;
