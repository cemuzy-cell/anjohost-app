-- 1. Equipe Anjo Host = administradores do cliente interno (o papel "master" passa a valer so dentro de cada cliente).
create or replace function public.is_master(_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ah_membros m join public.ah_clientes c on c.id = m.cliente_id
    where m.user_id = _uid and m.papel = 'admin' and m.ativo and c.plano = 'interno')
$$;

-- 2. Chamadas do servidor (chave de servico) informam o cliente no cabecalho x-cliente-id.
create or replace function public.cliente_atual()
returns uuid language sql stable security definer set search_path = public as $$
  with escolhido as (
    select p.cliente_atual_id as id from public.profiles p where p.id = auth.uid()
  ), valido as (
    select e.id from escolhido e join public.ah_clientes c on c.id = e.id
    where public.is_master() or (c.ativo and exists (
      select 1 from public.ah_membros m where m.user_id = auth.uid() and m.cliente_id = e.id and m.ativo))
  ), servidor as (
    select nullif(current_setting('request.headers', true)::json ->> 'x-cliente-id', '')::uuid as id
    where auth.uid() is null
      and (coalesce(current_setting('role', true), '') = 'service_role'
           or coalesce(current_setting('request.jwt.claims', true)::json ->> 'role', '') = 'service_role')
  )
  select coalesce(
    (select id from valido),
    (select m.cliente_id from public.ah_membros m join public.ah_clientes c on c.id = m.cliente_id
      where auth.uid() is not null and m.user_id = auth.uid() and m.ativo and c.ativo order by m.created_at limit 1),
    (select s.id from servidor s join public.ah_clientes c on c.id = s.id)
  )
$$;

-- 3. Admin do cliente gerencia os papeis da propria equipe (inclusive "master" dos modulos).
drop policy if exists "user_roles: gerenciar" on public.user_roles;
create policy "user_roles: gerenciar" on public.user_roles for all to authenticated
  using (public.is_master() or (public.membro_do_cliente_atual(user_id) and public.sou_admin_do_cliente()))
  with check (public.is_master() or (public.membro_do_cliente_atual(user_id) and public.sou_admin_do_cliente()));

-- 4. Pessoa criada pelas telas dos modulos entra na equipe do cliente atual.
create or replace function public.vincular_membro(_user uuid, _papel text default 'membro')
returns void language plpgsql security definer set search_path = public as $$
declare c uuid := public.cliente_atual();
begin
  if c is null or not public.sou_admin_do_cliente(c) then
    raise exception 'Apenas o administrador do cliente pode incluir pessoas';
  end if;
  insert into public.ah_membros (cliente_id, user_id, papel, blocos)
  select c, _user, case when _papel = 'admin' then 'admin' else 'membro' end, cl.blocos
  from public.ah_clientes cl where cl.id = c
  on conflict (cliente_id, user_id) do update set ativo = true;
  update public.profiles set cliente_atual_id = coalesce(cliente_atual_id, c) where id = _user;
end $$;
grant execute on function public.vincular_membro(uuid, text) to authenticated;
