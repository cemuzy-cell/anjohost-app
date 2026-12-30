-- 1. Funcoes da caixa de entrada do Atendimento (vinham do app original e faltavam no banco unico).
--    As mensagens herdam o cliente da conversa, inclusive quando quem grava e o servidor.
create unique index if not exists messages_external_id_key on public.messages (external_id);

CREATE OR REPLACE FUNCTION public.ingest_message(
  p_source text, p_channel public.channel, p_conv_external_id text,
  p_contact_name text, p_contact_phone text,
  p_msg_external_id text, p_direction text, p_body text,
  p_sender_name text, p_sent_via text, p_status text,
  p_media_type text, p_media_id text, p_created_at timestamptz,
  p_mark_unread boolean DEFAULT true
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_conv uuid; v_msg uuid; v_status text; v_closed_at timestamptz; v_reopen boolean;
BEGIN
  INSERT INTO public.conversations (source, channel, external_id, contact_name, contact_phone)
  VALUES (p_source, p_channel, p_conv_external_id, nullif(p_contact_name, ''), nullif(p_contact_phone, ''))
  ON CONFLICT (source, external_id) DO UPDATE SET
    contact_name = coalesce(nullif(excluded.contact_name, ''), public.conversations.contact_name),
    contact_phone = coalesce(excluded.contact_phone, public.conversations.contact_phone)
  RETURNING id, status INTO v_conv, v_status;

  INSERT INTO public.messages (conversation_id, external_id, direction, body, sender_name, sent_via, status, media_type, media_id, created_at, cliente_id)
  VALUES (v_conv, p_msg_external_id, p_direction, coalesce(p_body, ''), nullif(p_sender_name, ''), p_sent_via,
          nullif(p_status, ''), nullif(p_media_type, ''), nullif(p_media_id, ''), p_created_at,
          (SELECT c.cliente_id FROM public.conversations c WHERE c.id = v_conv))
  ON CONFLICT (external_id) DO NOTHING RETURNING id INTO v_msg;

  IF v_msg IS NULL THEN
    SELECT id INTO v_msg FROM public.messages WHERE external_id = p_msg_external_id;
    RETURN v_msg;
  END IF;

  IF p_direction <> 'note' THEN
    SELECT max(created_at) INTO v_closed_at FROM public.conversation_events
      WHERE conversation_id = v_conv AND kind = 'resolveu';
    v_reopen := p_direction = 'in' AND v_status = 'resolvida'
      AND p_created_at >= coalesce(v_closed_at, '-infinity'::timestamptz);
    UPDATE public.conversations SET
      last_message_preview = CASE WHEN p_created_at >= coalesce(last_message_at, '-infinity'::timestamptz) THEN left(coalesce(p_body, ''), 160) ELSE last_message_preview END,
      last_message_direction = CASE WHEN p_created_at >= coalesce(last_message_at, '-infinity'::timestamptz) THEN p_direction ELSE last_message_direction END,
      last_message_at = greatest(coalesce(last_message_at, p_created_at), p_created_at),
      last_inbound_at = CASE WHEN p_direction = 'in' THEN greatest(coalesce(last_inbound_at, p_created_at), p_created_at) ELSE last_inbound_at END,
      unread_count = CASE WHEN p_direction = 'in' AND (p_mark_unread OR v_reopen) THEN unread_count + 1
                          WHEN p_direction = 'out' AND p_created_at >= coalesce(last_inbound_at, '-infinity'::timestamptz) THEN 0
                          ELSE unread_count END,
      status = CASE WHEN v_reopen THEN 'aberta' ELSE status END,
      reopened_at = CASE WHEN v_reopen THEN now() ELSE reopened_at END,
      updated_at = now()
    WHERE id = v_conv;
    IF v_reopen THEN
      INSERT INTO public.conversation_events(conversation_id, kind) VALUES (v_conv, 'reabriu_automaticamente');
    END IF;
  END IF;
  RETURN v_msg;
END $$;

create or replace function public.record_outbound_message(
  p_conversation_id uuid, p_external_id text, p_body text, p_sent_by uuid,
  p_sender_name text, p_status text, p_error text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_msg uuid;
begin
  insert into public.messages (conversation_id, external_id, direction, body, sender_name, sent_by, sent_via, status, error, status_at, cliente_id)
  values (p_conversation_id, nullif(p_external_id, ''), 'out', p_body, p_sender_name, p_sent_by, 'app', nullif(p_status, ''), nullif(p_error, ''),
          case when nullif(p_status, '') is null then '{}'::jsonb else jsonb_build_object(p_status, now()) end,
          (select c.cliente_id from public.conversations c where c.id = p_conversation_id))
  on conflict (external_id) do update set sent_by = excluded.sent_by, sender_name = excluded.sender_name, sent_via = 'app'
  returning id into v_msg;

  if p_status is distinct from 'failed' then
    update public.conversations set
      last_message_preview = left(p_body, 160),
      last_message_direction = 'out',
      last_message_at = now(),
      unread_count = 0,
      updated_at = now()
    where id = p_conversation_id;
  end if;
  return v_msg;
end $$;

create or replace function public.apply_message_status(
  p_external_id text, p_status text, p_ts timestamptz, p_error text
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_cur text; v_rank_new int; v_rank_cur int;
begin
  select status into v_cur from public.messages where external_id = p_external_id for update;
  if not found then return false; end if;
  v_rank_new := case p_status when 'accepted' then 0 when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 when 'failed' then 4 else -1 end;
  v_rank_cur := case v_cur when 'accepted' then 0 when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 when 'failed' then 4 else -1 end;
  update public.messages set
    status = case when v_rank_new > v_rank_cur then p_status else v_cur end,
    status_at = case when status_at ? p_status then status_at else status_at || jsonb_build_object(p_status, p_ts) end,
    error = coalesce(nullif(p_error, ''), error)
  where external_id = p_external_id;
  return true;
end $$;

create or replace function public.claim_conversation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_prev uuid;
begin
  if not public.is_approved(auth.uid()) then raise exception 'Acesso não aprovado'; end if;
  select assigned_to into v_prev from public.conversations where id = p_id for update;
  if not found then raise exception 'Conversa não encontrada'; end if;
  if v_prev = auth.uid() then return; end if;
  update public.conversations set assigned_to = auth.uid(), assigned_at = now(), updated_at = now() where id = p_id;
  insert into public.conversation_events (conversation_id, actor_id, kind, target_id)
  values (p_id, auth.uid(), 'assumiu', v_prev);
end $$;

create or replace function public.transfer_conversation(p_id uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved(auth.uid()) then raise exception 'Acesso não aprovado'; end if;
  if not public.is_approved(p_user) then raise exception 'Atendente inválido'; end if;
  update public.conversations set assigned_to = p_user, assigned_at = now(), updated_at = now() where id = p_id;
  insert into public.conversation_events (conversation_id, actor_id, kind, target_id)
  values (p_id, auth.uid(), 'transferiu', p_user);
end $$;

create or replace function public.release_conversation(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_prev uuid;
begin
  if not public.is_approved(auth.uid()) then raise exception 'Acesso não aprovado'; end if;
  select assigned_to into v_prev from public.conversations where id = p_id for update;
  if v_prev is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin') then
    raise exception 'Só quem está com a conversa pode liberá-la';
  end if;
  update public.conversations set assigned_to = null, assigned_at = null, updated_at = now() where id = p_id;
  insert into public.conversation_events (conversation_id, actor_id, kind, target_id)
  values (p_id, auth.uid(), 'liberou', v_prev);
end $$;

CREATE OR REPLACE FUNCTION public.set_conversation_status(p_id uuid, p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_approved(auth.uid()) THEN RAISE EXCEPTION 'Acesso não aprovado'; END IF;
  IF p_status NOT IN ('aberta', 'resolvida') THEN RAISE EXCEPTION 'Status inválido'; END IF;
  UPDATE public.conversations SET status = p_status,
    reopened_at = CASE WHEN p_status = 'aberta' THEN now() ELSE null END,
    unread_count = CASE WHEN p_status = 'resolvida' THEN 0 ELSE unread_count END,
    updated_at = now() WHERE id = p_id;
  INSERT INTO public.conversation_events(conversation_id, actor_id, kind)
  VALUES (p_id, auth.uid(), CASE WHEN p_status = 'resolvida' THEN 'resolveu' ELSE 'reabriu' END);
END $$;

create or replace function public.mark_conversation_read(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_approved(auth.uid()) then raise exception 'Acesso não aprovado'; end if;
  update public.conversations set unread_count = 0 where id = p_id and unread_count <> 0;
end $$;

CREATE OR REPLACE FUNCTION public.set_message_media(p_external_id text, p_media_id text, p_mime text, p_name text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  update public.messages set
    media_id = nullif(p_media_id, ''),
    media_mime = coalesce(nullif(p_mime, ''), media_mime),
    media_name = coalesce(nullif(p_name, ''), media_name)
  where external_id = p_external_id;
  return found;
end $$;

CREATE OR REPLACE FUNCTION public.record_outbound_image(p_conversation_id uuid, p_external_id text, p_body text, p_sent_by uuid, p_sender_name text, p_status text, p_error text, p_media_id text, p_mime text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  v_id := public.record_outbound_message(p_conversation_id, p_external_id, p_body, p_sent_by, p_sender_name, p_status, p_error);
  UPDATE public.messages SET media_type = 'image', media_id = p_media_id, media_mime = p_mime, media_name = p_name WHERE id = v_id;
  RETURN v_id;
END $$;

grant execute on function public.ingest_message(text, public.channel, text, text, text, text, text, text, text, text, text, text, text, timestamptz, boolean) to service_role;
grant execute on function public.record_outbound_message(uuid, text, text, uuid, text, text, text) to service_role;
grant execute on function public.record_outbound_image(uuid, text, text, uuid, text, text, text, text, text, text) to service_role;
grant execute on function public.apply_message_status(text, text, timestamptz, text) to service_role;
grant execute on function public.set_message_media(text, text, text, text) to service_role;
grant execute on function public.claim_conversation(uuid) to authenticated;
grant execute on function public.transfer_conversation(uuid, uuid) to authenticated;
grant execute on function public.release_conversation(uuid) to authenticated;
grant execute on function public.set_conversation_status(uuid, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- 2. Conversas do Airbnb e da Booking que chegam pela Channex: uma chamada grava a conversa inteira.
create or replace function public.ingest_channex_thread(p_cliente uuid, p_conv jsonb, p_msgs jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_existia boolean;
  v_canal public.channel := (p_conv ->> 'channel')::public.channel;
  m jsonb;
  n integer := 0;
  total integer := jsonb_array_length(coalesce(p_msgs, '[]'::jsonb));
begin
  select true into v_existia from public.conversations where source = 'channex' and external_id = p_conv ->> 'external_id';
  insert into public.conversations (source, channel, external_id, contact_name, cliente_id, listing_name, reservation_code, check_in, check_out, status, last_message_at, last_inbound_at)
  values ('channex', v_canal, p_conv ->> 'external_id', nullif(p_conv ->> 'contact_name', ''), p_cliente,
          nullif(p_conv ->> 'listing_name', ''), nullif(p_conv ->> 'reservation_code', ''),
          nullif(p_conv ->> 'check_in', '')::date, nullif(p_conv ->> 'check_out', '')::date, 'aberta', null, null)
  on conflict (source, external_id) do update set
    contact_name = coalesce(nullif(excluded.contact_name, ''), public.conversations.contact_name),
    listing_name = coalesce(excluded.listing_name, public.conversations.listing_name),
    reservation_code = coalesce(excluded.reservation_code, public.conversations.reservation_code),
    check_in = coalesce(excluded.check_in, public.conversations.check_in),
    check_out = coalesce(excluded.check_out, public.conversations.check_out),
    cliente_id = coalesce(public.conversations.cliente_id, excluded.cliente_id);

  for m in select * from jsonb_array_elements(coalesce(p_msgs, '[]'::jsonb)) loop
    n := n + 1;
    perform public.ingest_message('channex', v_canal, p_conv ->> 'external_id', coalesce(p_conv ->> 'contact_name', ''), '',
      m ->> 'id', m ->> 'direction', coalesce(m ->> 'body', ''), coalesce(m ->> 'sender', ''), 'channex', '', '', '',
      (m ->> 'created_at')::timestamptz, coalesce(v_existia, false) or (n = total and m ->> 'direction' = 'in'));
  end loop;

  update public.conversations set external_updated_at = nullif(p_conv ->> 'updated_at', '')::timestamptz
  where source = 'channex' and external_id = p_conv ->> 'external_id';
  return n;
end $$;
revoke all on function public.ingest_channex_thread(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_channex_thread(uuid, jsonb, jsonb) to service_role;

-- 3. Hotel: uma reserva do espaco inteiro (anuncio pai) vira uma hospedagem por cama/quarto.
drop index if exists public.htl_hospedagens_booking_uidx;
create unique index if not exists htl_hospedagens_booking_unidade_uidx on public.htl_hospedagens
  (booking_id, quarto_id, coalesce(leito_id, '00000000-0000-0000-0000-000000000000'::uuid)) where booking_id is not null;
