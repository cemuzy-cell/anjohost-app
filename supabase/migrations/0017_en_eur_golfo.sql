-- Ingles, euro e moedas do Golfo; paises de Europa, Africa lusofona e Golfo
alter table public.ah_clientes drop constraint if exists ah_clientes_idioma_check;
alter table public.ah_clientes add constraint ah_clientes_idioma_check check (idioma in ('pt','es','en'));
alter table public.ah_clientes drop constraint if exists ah_clientes_moeda_check;
alter table public.ah_clientes add constraint ah_clientes_moeda_check check (moeda in ('BRL','MXN','COP','USD','EUR','AED','SAR','QAR'));
alter table public.ah_clientes drop constraint if exists ah_clientes_pais_check;
alter table public.ah_clientes add constraint ah_clientes_pais_check check (pais in ('BR','MX','CO','AR','CL','UY','PE','PT','ES','AE','SA','QA','AO','CV','OUTRO'));
