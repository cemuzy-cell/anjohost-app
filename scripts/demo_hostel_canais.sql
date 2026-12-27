-- Hostel Demo: anuncios no channel manager ligados a quartos/camas + reservas novas dos canais para importar
begin;
do $$
declare cli uuid := 'dddddddd-0000-4000-8000-0000000a05e1'; hoje date := current_date; l1 uuid; l2 uuid; l3 uuid; l4 uuid;
begin
  delete from public.ch_bookings where cliente_id = cli;
  update public.htl_quartos set listing_id = null where cliente_id = cli;
  update public.htl_leitos set listing_id = null where cliente_id = cli;
  delete from public.ch_listings where cliente_id = cli;
  insert into public.ch_listings (name, short_name, base_price, cliente_id, sort_order) values ('Quarto duplo com vista (202)', '202 Vista', 260, cli, 1) returning id into l1;
  insert into public.ch_listings (name, short_name, base_price, cliente_id, sort_order) values ('Quarto família (201)', '201 Família', 340, cli, 2) returning id into l2;
  insert into public.ch_listings (name, short_name, base_price, cliente_id, sort_order) values ('Cama em dormitório misto 8 (cama 1)', 'Dorm 8 · Cama 1', 75, cli, 3) returning id into l3;
  insert into public.ch_listings (name, short_name, base_price, cliente_id, sort_order) values ('Cama em dormitório feminino 6 (cama 1)', 'Dorm F6 · Cama 1', 80, cli, 4) returning id into l4;
  update public.htl_quartos set listing_id = l1 where cliente_id = cli and nome = '202 Vista';
  update public.htl_quartos set listing_id = l2 where cliente_id = cli and nome = '201 Família';
  update public.htl_leitos set listing_id = l3 where cliente_id = cli and ordem = 1 and quarto_id = (select id from public.htl_quartos where cliente_id = cli and nome = 'Dorm Misto 8');
  update public.htl_leitos set listing_id = l4 where cliente_id = cli and ordem = 1 and quarto_id = (select id from public.htl_quartos where cliente_id = cli and nome = 'Dorm Feminino 6');
  -- reservas novas, alem do horizonte ja ocupado do demo (entram no mapa ao importar)
  insert into public.ch_bookings (listing_id, guest_name, guests, channel, check_in, check_out, total, status) values
    (l1, 'Charlotte Evans', 2, 'booking', hoje + 27, hoje + 31, 1080, 'confirmada'),
    (l1, 'Rodrigo Azevedo', 2, 'airbnb', hoje + 33, hoje + 36, 795, 'confirmada'),
    (l2, 'Família Kowalski', 4, 'expedia', hoje + 28, hoje + 33, 1750, 'confirmada'),
    (l3, 'Max Hoffmann', 1, 'hostelworld', hoje + 27, hoje + 30, 225, 'confirmada'),
    (l3, 'Inés Navarro', 1, 'booking', hoje + 31, hoje + 35, 300, 'confirmada'),
    (l4, 'Sarah Kim', 1, 'hostelworld', hoje + 28, hoje + 32, 320, 'confirmada');
end $$;
commit;
select (select count(*) from public.ch_bookings where cliente_id = 'dddddddd-0000-4000-8000-0000000a05e1') reservas,
       (select count(*) from public.htl_quartos where listing_id is not null and cliente_id = 'dddddddd-0000-4000-8000-0000000a05e1')
     + (select count(*) from public.htl_leitos where listing_id is not null and cliente_id = 'dddddddd-0000-4000-8000-0000000a05e1') vinculos;
