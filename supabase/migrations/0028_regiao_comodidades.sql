-- Regiao e comodidades de cada anuncio: entram na IA de precos (preco base e revisao diaria).
alter table public.ch_listings add column if not exists regiao text;
alter table public.ch_listings add column if not exists comodidades text;

-- Casa Iter (hostel em Lencois e Itacare)
do $$
declare c uuid := '706c8436-c6d8-4c6b-877a-880bf9976af8';
  lencois text := 'Lençóis/BA, Chapada Diamantina (trilhas, cachoeiras, Morro do Pai Inácio a 29 km). Hostel no centro histórico, Rua Bela Vista 97, a 2 minutos a pé do centro.';
  itacare text := 'Itacaré/BA, litoral sul da Bahia (praias, surf, trilhas na mata atlântica).';
  comum text := 'Wi-Fi, cozinha compartilhada, área comum, sala de jogos, terraço com vista da cidade, aceita pets. Nota 8,1 na Booking (65 avaliações).';
begin
  update public.ch_listings set regiao = case when name like 'Itacaré%' then itacare else lencois end where cliente_id = c and regiao is null;
  update public.ch_listings set comodidades = v.txt from (values
    ('CasaMandala Dormitório 1 (cama)', 'Cama em dormitório compartilhado de 6 camas (15 m²), banheiro compartilhado, armário com chave. ' || comum),
    ('CasaMandala Dormitório 2 (cama)', 'Cama em dormitório compartilhado de 6 camas (15 m²), banheiro compartilhado, armário com chave. ' || comum),
    ('CasaMandala Quartos Compartilhados', 'Os dois dormitórios inteiros (12 camas) para grupos, banheiros compartilhados. ' || comum),
    ('CasaMandala Quarto Priv', 'Quarto família privativo (15 m²) para até 7 pessoas, banheiro compartilhado. ' || comum),
    ('CasaMandala Suíte Luxo', 'Suíte privativa para casal (14 m²) com banheiro privativo. ' || comum),
    ('Itacaré Quarto A Onda', 'Quarto privativo para 2 pessoas.'),
    ('Itacaré Quarto Sol', 'Quarto privativo para até 3 pessoas (vendido como quádruplo na Booking).'),
    ('Itacaré Quarto Aura', 'Quarto compartilhado inteiro com 4 camas.'),
    ('Itacaré Aura (cama)', 'Cama em quarto compartilhado de 4 camas.'),
    ('Itacaré Quarto Mare', 'Quarto compartilhado inteiro com 3 camas.'),
    ('Itacaré Mare (cama)', 'Cama em quarto compartilhado de 3 camas.')
  ) as v(nome, txt) where cliente_id = c and name = v.nome and comodidades is null;
end $$;
select name, left(regiao, 25) regiao, left(comodidades, 40) comodidades from public.ch_listings where cliente_id = '706c8436-c6d8-4c6b-877a-880bf9976af8' order by name;
