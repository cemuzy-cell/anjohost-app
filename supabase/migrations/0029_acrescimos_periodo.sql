-- Acrescimos por periodo (Reveillon, Carnaval...): % em cima do preco sugerido (regras/IA), usados pelo
-- preco automatico e pela tela Precos IA. imoveis nulo = todos os imoveis do cliente.
create table if not exists public.ch_acrescimos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.ah_clientes (id) on delete cascade default public.cliente_atual(),
  nome text not null,
  de date not null,
  ate date not null,
  pct numeric(6,2) not null check (pct > -100 and pct <= 500),
  imoveis uuid[],
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  constraint ch_acrescimos_datas check (ate >= de)
);
create index if not exists ch_acrescimos_cliente_idx on public.ch_acrescimos (cliente_id, de);
alter table public.ch_acrescimos enable row level security;
drop policy if exists "ch_acrescimos: cliente atual" on public.ch_acrescimos;
create policy "ch_acrescimos: cliente atual" on public.ch_acrescimos for all to authenticated
  using (cliente_id = public.cliente_atual()) with check (cliente_id = public.cliente_atual());
grant select, insert, update, delete on public.ch_acrescimos to authenticated;

-- Casa Iter: Ano Novo +35% e Carnaval +50% sobre o sugerido; maximo do automatico cobre os precos ja aplicados; automatico ligado
do $$
declare c uuid := '706c8436-c6d8-4c6b-877a-880bf9976af8';
begin
  if not exists (select 1 from public.ch_acrescimos where cliente_id = c) then
    insert into public.ch_acrescimos (cliente_id, nome, de, ate, pct) values
      (c, 'Ano Novo', '2026-12-30', '2027-01-01', 35),
      (c, 'Carnaval', '2027-02-05', '2027-02-09', 50);
  end if;
  update public.ch_listings l set
    preco_auto_max = greatest(coalesce(l.preco_auto_max, 0), coalesce((
      select ceil(max(r.price) / 5) * 5 from public.ch_rates r
      where r.listing_id = l.id and r.date between current_date and current_date + 180), 0)),
    preco_auto = true
  where l.cliente_id = c and l.active;
end $$;
select short_name, base_price, preco_auto_min, preco_auto_max, preco_auto from public.ch_listings where cliente_id = '706c8436-c6d8-4c6b-877a-880bf9976af8' order by name;
