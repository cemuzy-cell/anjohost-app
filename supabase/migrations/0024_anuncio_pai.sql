-- Anuncio "pai" que bloqueia junto com os "filhos" (ex.: dormitorio inteiro no Airbnb x camas na Booking).
-- Se o pai estiver reservado, os filhos ficam sem disponibilidade; se qualquer filho tiver reserva, o pai fecha.
alter table public.ch_listings add column if not exists pai_id uuid references public.ch_listings(id) on delete set null;
create index if not exists ch_listings_pai_idx on public.ch_listings(pai_id);
