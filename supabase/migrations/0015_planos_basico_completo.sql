-- Planos de acesso: Basico (operacao + portal do proprietario) e Completo (tudo).
-- Novo bloco "ia" para os agentes de IA. O Portal do Proprietario passa para o bloco operacao (so no app).
-- Basico: sem CRM, Comissoes (bloco comercial), RH (gestao), Financeiro e IA.

-- 1. Valores do plano ------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.ah_clientes'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%plano%'
  loop
    execute format('alter table public.ah_clientes drop constraint %I', r.conname);
  end loop;
end $$;

update public.ah_clientes set plano = case plano when 'essencial' then 'basico' when 'operacao' then 'completo' else plano end;

alter table public.ah_clientes
  add constraint ah_clientes_plano_check check (plano in ('basico', 'completo', 'personalizado', 'interno'));
alter table public.ah_clientes alter column plano set default 'completo';
alter table public.ah_clientes alter column blocos set default '{operacao,comercial,gestao,financeiro,ia}';

-- 2. Blocos sempre de acordo com o plano (personalizado escolhe a mao) -----------------------
create or replace function public.blocos_do_plano(_plano text)
returns text[] language sql immutable as $$
  select case _plano
    when 'basico' then array['operacao']
    when 'completo' then array['operacao','comercial','gestao','financeiro','ia']
    when 'interno' then array['operacao','comercial','gestao','financeiro','ia']
    else null end
$$;

create or replace function public.ah_clientes_blocos_plano()
returns trigger language plpgsql as $$
begin
  if public.blocos_do_plano(new.plano) is not null then
    new.blocos := public.blocos_do_plano(new.plano);
  end if;
  return new;
end $$;

drop trigger if exists ah_clientes_blocos_plano on public.ah_clientes;
create trigger ah_clientes_blocos_plano before insert or update of plano, blocos on public.ah_clientes
  for each row execute function public.ah_clientes_blocos_plano();

update public.ah_clientes set blocos = public.blocos_do_plano(plano) where plano <> 'personalizado';

-- quem ja tinha os quatro blocos antigos passa a ter a IA tambem
update public.ah_membros set blocos = blocos || array['ia']
where blocos @> array['operacao','comercial','gestao','financeiro'] and not (blocos @> array['ia']);

-- 3. Acesso -----------------------------------------------------------------------------------
create or replace function public.meu_acesso()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'cliente_id', c.id,
    'cliente_nome', c.nome,
    'plano', c.plano,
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

/** A pessoa tem o bloco liberado no cliente atual? (usado no servidor antes de chamar a IA) */
create or replace function public.tem_bloco(_bloco text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(_bloco = any (array(select json_array_elements_text(public.meu_acesso() -> 'blocos'))), false)
$$;

grant execute on function public.meu_acesso(), public.tem_bloco(text), public.blocos_do_plano(text) to authenticated;
