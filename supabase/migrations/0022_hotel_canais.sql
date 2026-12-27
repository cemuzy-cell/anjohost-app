-- Modulo Hotel: liga quartos privativos e camas de dormitorio aos anuncios do channel manager
-- (ch_listings) para importar as reservas dos canais (ch_bookings) para o mapa do hotel.

alter table public.htl_quartos add column if not exists listing_id uuid references public.ch_listings (id) on delete set null;
alter table public.htl_leitos add column if not exists listing_id uuid references public.ch_listings (id) on delete set null;
create unique index if not exists htl_quartos_listing_uidx on public.htl_quartos (listing_id) where listing_id is not null;
create unique index if not exists htl_leitos_listing_uidx on public.htl_leitos (listing_id) where listing_id is not null;

-- Uma reserva do canal vira no maximo uma hospedagem.
create unique index if not exists htl_hospedagens_booking_uidx on public.htl_hospedagens (booking_id) where booking_id is not null;

select count(*) as colunas from information_schema.columns
where table_schema = 'public' and column_name = 'listing_id' and table_name in ('htl_quartos', 'htl_leitos');
