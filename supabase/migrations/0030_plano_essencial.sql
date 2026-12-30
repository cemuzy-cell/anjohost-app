-- Plano Essencial (codigo 'basico'): o que e vendido inclui channel manager, precificacao dinamica, IA de
-- atendimento, check-in, faxinas, manutencao e financeiro/repasses -> blocos operacao, financeiro e ia.
create or replace function public.blocos_do_plano(_plano text)
returns text[] language sql immutable as $$
  select case _plano
    when 'basico' then array['operacao','financeiro','ia']
    when 'completo' then array['operacao','comercial','gestao','financeiro','ia']
    when 'interno' then array['operacao','comercial','gestao','financeiro','ia']
    else null end
$$;
update public.ah_clientes set blocos = public.blocos_do_plano(plano) where plano = 'basico';
-- membros (nao admins) dos clientes Essencial passam a ver os blocos novos tambem
update public.ah_membros m set blocos = (select array(select distinct unnest(m.blocos || array['financeiro','ia'])))
from public.ah_clientes c where c.id = m.cliente_id and c.plano = 'basico';
select nome, plano, blocos from public.ah_clientes order by nome;
