-- Historico de uso: quem fez o que, e quando. Acessos (login, 2 fatores, saida), telas abertas
-- e alteracoes em reservas, imoveis e precos. O master ve tudo; o admin do cliente ve o do proprio cliente;
-- cada pessoa ve o proprio historico.
create table if not exists public.ah_historico (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  email text default (auth.jwt() ->> 'email'),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  acao text not null,
  detalhe jsonb not null default '{}'::jsonb,
  agente text
);
create index if not exists ah_historico_cliente_data on public.ah_historico (cliente_id, created_at desc);
create index if not exists ah_historico_user_data on public.ah_historico (user_id, created_at desc);

alter table public.ah_historico enable row level security;
drop policy if exists "ah_historico: grava o proprio" on public.ah_historico;
create policy "ah_historico: grava o proprio" on public.ah_historico for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists "ah_historico: ver" on public.ah_historico;
create policy "ah_historico: ver" on public.ah_historico for select to authenticated
  using (public.is_master() or user_id = auth.uid() or (cliente_id is not null and public.sou_admin_do_cliente(cliente_id)));
grant select, insert on public.ah_historico to authenticated;

-- registro automatico de alteracoes (funciona tambem quando a mudanca vem pela API do app)
create or replace function public.ah_historico_registra() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  linha jsonb := to_jsonb(coalesce(new, old));
  nome text;
begin
  if auth.uid() is null then return coalesce(new, old); end if; -- servidor (Channex, robos): ja fica no log de sincronizacao
  nome := coalesce(linha ->> 'name', linha ->> 'guest_name', linha ->> 'nome');
  insert into public.ah_historico (user_id, email, cliente_id, acao, detalhe)
  values (
    auth.uid(), auth.jwt() ->> 'email', (linha ->> 'cliente_id')::uuid,
    tg_table_name || ':' || lower(tg_op),
    jsonb_strip_nulls(jsonb_build_object(
      'id', linha ->> 'id', 'nome', nome,
      'entrada', linha ->> 'check_in', 'saida', linha ->> 'check_out', 'status', linha ->> 'status',
      'preco_base', linha ->> 'base_price'))
  );
  return coalesce(new, old);
end $$;

drop trigger if exists ah_historico_ch_bookings on public.ch_bookings;
create trigger ah_historico_ch_bookings after insert or update or delete on public.ch_bookings
  for each row execute function public.ah_historico_registra();
drop trigger if exists ah_historico_ch_listings on public.ch_listings;
create trigger ah_historico_ch_listings after insert or update or delete on public.ch_listings
  for each row execute function public.ah_historico_registra();

-- precos: um registro por comando (uma faixa de dias), nao um por dia
create or replace function public.ah_historico_precos() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n integer;
  de date;
  ate date;
  cli uuid;
begin
  if auth.uid() is null then return null; end if;
  select count(*), min(date), max(date), min(cliente_id::text)::uuid into n, de, ate, cli from novas;
  if n > 0 then
    insert into public.ah_historico (user_id, email, cliente_id, acao, detalhe)
    values (auth.uid(), auth.jwt() ->> 'email', cli, 'ch_rates:' || lower(tg_op),
      jsonb_build_object('dias', n, 'de', de, 'ate', ate));
  end if;
  return null;
end $$;
drop trigger if exists ah_historico_ch_rates_ins on public.ch_rates;
create trigger ah_historico_ch_rates_ins after insert on public.ch_rates
  referencing new table as novas for each statement execute function public.ah_historico_precos();
drop trigger if exists ah_historico_ch_rates_upd on public.ch_rates;
create trigger ah_historico_ch_rates_upd after update on public.ch_rates
  referencing new table as novas for each statement execute function public.ah_historico_precos();
