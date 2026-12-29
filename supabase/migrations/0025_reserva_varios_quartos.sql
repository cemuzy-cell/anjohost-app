-- Reserva da Channex com varios quartos/camas: uma linha por quarto.
alter table public.ch_bookings add column if not exists channex_room_idx integer not null default 0;
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.ch_bookings'::regclass and contype = 'u'
    and pg_get_constraintdef(oid) ilike '%(channex_booking_id)%' loop
    execute format('alter table public.ch_bookings drop constraint %I', c);
  end loop;
end $$;
create unique index if not exists ch_bookings_channex_quarto on public.ch_bookings (channex_booking_id, channex_room_idx);

-- Sobreposicao: anuncio com varias unidades (camas) aceita reservas no mesmo dia ate o numero de unidades.
alter table public.ch_bookings drop constraint if exists ch_bookings_sem_sobreposicao;
create or replace function public.ch_bookings_checa_sobreposicao() returns trigger language plpgsql as $$
declare
  limite integer;
  ocupadas integer;
begin
  if new.status <> 'confirmada' then return new; end if;
  select coalesce(unidades, 1) into limite from public.ch_listings where id = new.listing_id;
  select max(n) into ocupadas from (
    select d, count(*) as n
    from public.ch_bookings b, generate_series(new.check_in, new.check_out - 1, interval '1 day') d
    where b.listing_id = new.listing_id and b.status = 'confirmada' and b.id <> new.id
      and d >= b.check_in and d < b.check_out
    group by d
  ) x;
  if coalesce(ocupadas, 0) >= coalesce(limite, 1) then
    raise exception 'ch_bookings_sem_sobreposicao: datas ocupadas neste anuncio' using errcode = '23P01';
  end if;
  return new;
end $$;
drop trigger if exists ch_bookings_sobreposicao on public.ch_bookings;
create trigger ch_bookings_sobreposicao before insert or update of check_in, check_out, status, listing_id on public.ch_bookings
  for each row execute function public.ch_bookings_checa_sobreposicao();
