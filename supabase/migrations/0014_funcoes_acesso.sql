-- Funcoes de acesso usadas pelos modulos (estavam faltando no banco unico).

create or replace function public.is_staff(_user_id uuid default null, _uid uuid default null, _u uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = coalesce(_user_id, _uid, _u, auth.uid())
    and role::text in ('master','admin','supervisor','gestor','operador','operator','estagiario','rh','finance','atendente','equipe'))
$$;

create or replace function public.touch_last_seen()
returns void language sql security definer set search_path = public as $$
  update public.profiles set last_seen_at = now() where id = auth.uid();
$$;

create or replace function public.is_approved(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff(_user_id) or coalesce((select approved from public.profiles where id = _user_id), false)
$$;

create or replace function public.is_demo(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role::text = 'demo')
$$;

create or replace function public.can_manage_leads(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role::text in ('master','admin','supervisor','gestor','closer'))
$$;

create or replace function public.list_team_names()
returns table (id uuid, nome text) language sql stable security definer set search_path = public as $$
  select p.id, coalesce(nullif(p.nome, ''), nullif(p.full_name, ''), p.email) from public.profiles p
  where exists (select 1 from public.user_roles r where r.user_id = p.id) order by 2
$$;

create or replace function public.cleaning_types()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct cleaning_type order by cleaning_type) filter (where cleaning_type <> ''), array['Saída','Manutenção','Faxina pesada'])
  from public.cleanings where cliente_id = public.cliente_atual()
$$;

create or replace function public.group_monthly_totals(_month date)
returns table (rule_id uuid, rule_name text, entries bigint, pending bigint, total numeric) language sql stable security definer set search_path = public as $$
  select c.rule_id, coalesce(r.name, 'Sem regra'), count(*), count(*) filter (where c.status = 'pendente'), coalesce(sum(c.commission_value), 0)
  from public.commissions c left join public.commission_rules r on r.id = c.rule_id
  where c.cliente_id = public.cliente_atual() and date_trunc('month', c.sale_date) = date_trunc('month', _month)
  group by c.rule_id, r.name order by 5 desc
$$;

grant execute on function public.is_staff(uuid, uuid, uuid), public.touch_last_seen(), public.is_approved(uuid), public.is_demo(uuid),
  public.can_manage_leads(uuid), public.list_team_names(), public.cleaning_types(), public.group_monthly_totals(date) to authenticated;
