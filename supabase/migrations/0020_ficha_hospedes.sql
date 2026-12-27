-- Ficha dos hospedes preenchida pelo proprio hospede no guia (/h/<token>):
-- dados pessoais + foto do documento (frente/verso) + selfie de cada pessoa da reserva.

alter table public.ch_reserva_hospedes add column if not exists doc_tipo text;        -- rg, cnh, passaporte, rne
alter table public.ch_reserva_hospedes add column if not exists nacionalidade text;
alter table public.ch_reserva_hospedes add column if not exists doc_frente text;      -- caminho no bucket hospedes-docs
alter table public.ch_reserva_hospedes add column if not exists doc_verso text;
alter table public.ch_reserva_hospedes add column if not exists selfie text;
alter table public.ch_reserva_hospedes add column if not exists enviado_pelo_hospede boolean not null default false;

alter table public.ch_bookings add column if not exists ficha_enviada_em timestamptz;

-- Bucket privado: so o servidor grava (URL assinada pelo token da reserva) e so a equipe do cliente le.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hospedes-docs', 'hospedes-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;

-- Caminho dos arquivos: <cliente_id>/<booking_id>/<arquivo>
drop policy if exists "hospedes-docs: equipe do cliente le" on storage.objects;
create policy "hospedes-docs: equipe do cliente le" on storage.objects
  for select to authenticated
  using (bucket_id = 'hospedes-docs' and ((storage.foldername(name))[1] = public.cliente_atual()::text or public.is_master()));

drop policy if exists "hospedes-docs: equipe do cliente apaga" on storage.objects;
create policy "hospedes-docs: equipe do cliente apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'hospedes-docs' and ((storage.foldername(name))[1] = public.cliente_atual()::text or public.is_master()));
