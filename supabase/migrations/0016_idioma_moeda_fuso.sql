-- Anjo Host LATAM: idioma, moeda e fuso por cliente.
alter table public.ah_clientes
  add column if not exists idioma text not null default 'pt',
  add column if not exists moeda text not null default 'BRL',
  add column if not exists fuso text not null default 'America/Sao_Paulo',
  add column if not exists pais text not null default 'BR';

alter table public.ah_clientes drop constraint if exists ah_clientes_idioma_check;
alter table public.ah_clientes add constraint ah_clientes_idioma_check check (idioma in ('pt','es'));
alter table public.ah_clientes drop constraint if exists ah_clientes_moeda_check;
alter table public.ah_clientes add constraint ah_clientes_moeda_check check (moeda in ('BRL','MXN','COP','USD'));
alter table public.ah_clientes drop constraint if exists ah_clientes_pais_check;
alter table public.ah_clientes add constraint ah_clientes_pais_check check (pais in ('BR','MX','CO','AR','CL','UY','PE','OUTRO'));

create or replace function public.meu_acesso()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'cliente_id', c.id,
    'cliente_nome', c.nome,
    'plano', c.plano,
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
