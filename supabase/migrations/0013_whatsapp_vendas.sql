-- Agente de WhatsApp para interessados na Anjo Host (vendas). So a equipe master enxerga.

create table if not exists public.wa_config (
  id int primary key default 1 check (id = 1),
  ativo boolean not null default false,          -- liga/desliga as respostas automaticas
  nome_agente text not null default 'Anjo',
  instrucoes text,                               -- orientacoes extras da equipe
  link_essencial text,                           -- checkout Hotmart do plano Essencial
  link_operacao text,                            -- checkout Hotmart do plano Operacao
  pausa_horas int not null default 12 check (pausa_horas between 1 and 168), -- depois que um humano responde, o agente espera
  updated_at timestamptz not null default now()
);
insert into public.wa_config (id) values (1) on conflict do nothing;

create table if not exists public.wa_conversas (
  id uuid primary key default gen_random_uuid(),
  telefone text not null unique,                 -- wa_id (so numeros, com DDI)
  nome text,
  estado text not null default 'agente' check (estado in ('agente', 'humano', 'encerrada')),
  etapa text not null default 'novo' check (etapa in ('novo', 'qualificado', 'proposta', 'cliente', 'perdido')),
  imoveis int,
  cidade text,
  canais text,
  sistema_atual text,
  plano_sugerido text,
  resumo text,
  precisa_humano boolean not null default false,
  motivo_humano text,
  humano_em timestamptz,                         -- ultima vez que alguem da equipe respondeu
  ultima_msg_em timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists wa_conversas_ultima_idx on public.wa_conversas (ultima_msg_em desc);

create table if not exists public.wa_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.wa_conversas (id) on delete cascade,
  wa_msg_id text unique,
  direcao text not null check (direcao in ('in', 'out')),
  autor text not null check (autor in ('cliente', 'agente', 'humano')),
  tipo text not null default 'text',
  texto text,
  created_at timestamptz not null default now()
);
create index if not exists wa_mensagens_conversa_idx on public.wa_mensagens (conversa_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['wa_config','wa_conversas','wa_mensagens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || ': master', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_master()) with check (public.is_master())', t || ': master', t);
  end loop;
end $$;
