-- Anuncio com varias unidades iguais (ex.: quarto compartilhado com 12 camas vendidas uma a uma).
-- A disponibilidade enviada a Channex passa a ser unidades - reservas do dia.
alter table public.ch_listings add column if not exists unidades integer not null default 1;
alter table public.ch_listings drop constraint if exists ch_listings_unidades_chk;
alter table public.ch_listings add constraint ch_listings_unidades_chk check (unidades between 1 and 500);
