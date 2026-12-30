-- CRM de vendas da Anjo Host (so a equipe master ve): leads, etapas, proposta e dados do contrato.
create table if not exists public.ah_vendas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  nome text not null,
  empresa text, documento text, email text, whatsapp text, cidade text, endereco text, imoveis text,
  unidades integer check (unidades is null or unidades > 0),
  plano text check (plano in ('essencial','operacao','sob_medida')),
  canais text,
  manutencao text not null default 'padrao' check (manutencao in ('padrao','completa')),
  adicionais text,
  pagamento text not null default 'pix' check (pagamento in ('pix','cartao')),
  vencimento integer check (vencimento between 1 and 31),
  inicio date,
  origem text,
  etapa text not null default 'novo' check (etapa in ('novo','contato','demo','proposta','contrato','cliente','perdido')),
  proximo_passo text,
  proximo_em timestamptz,
  desconto_extra_pct numeric(5,2) not null default 0,
  anuidade_manual numeric(12,2),
  manutencao_manual numeric(12,2),
  notas text,
  criado_por uuid default auth.uid()
);
create index if not exists ah_vendas_etapa_idx on public.ah_vendas (etapa, proximo_em);
alter table public.ah_vendas enable row level security;
drop policy if exists "ah_vendas: master" on public.ah_vendas;
create policy "ah_vendas: master" on public.ah_vendas for all to authenticated using (public.is_master()) with check (public.is_master());
grant select, insert, update, delete on public.ah_vendas to authenticated;

-- leads ja trabalhados no WhatsApp e no e-mail (dez/2026)
insert into public.ah_vendas (nome, empresa, whatsapp, email, cidade, unidades, plano, canais, etapa, origem, proximo_passo, proximo_em, notas)
select nome, empresa, whatsapp, email, cidade, unidades::int, plano, canais, etapa, origem, proximo_passo, proximo_em::timestamptz, notas from (values
('Nelson Filho','HG Hospedagem',null,'nelsonf1507@gmail.com','Guarulhos/SP',70,'sob_medida','Stays hoje; quer Airbnb, Booking, Expedia, Decolar','contato','E-mail','Confirmar demonstração (qua 30/12 15h ou seg 04/01 10h)','2026-12-30 15:00 -03','29/12 23:28 — Respondido pelo contato@anjohost: piloto no GRU Residence, preços Essencial/Operação, proposta sob medida para 70+, site adicional, migração no mesmo dia com API, 7 dias + pro rata, suporte 24/7. O e-mail veio de mestre-nelson@muse.ai (assistente).'),
('Marcelo',null,'+55 11 94029-6581',null,null,null,null,null,'demo','WhatsApp','Demonstração por Meet (vik-xppv-esc)','2026-12-30 11:00 -03','Estrangeiro: não prometer 12x, parcelas que o cartão aceitar.'),
('Lucas','Casa Iter Hostel & Base Trail','+55 75 9827-8424','casamandalacoliving@gmail.com','Lençóis/BA e Itacaré/BA',8,'operacao','Airbnb, Booking','cliente','WhatsApp',null,null,'27/12 — Fechou: Operação com 30% no 1º ano + manutenção R$ 100. 29/12 — Channex, mapa do hotel, inventário, atendimento e preços implantados.'),
('Sabrina Silveira Assaf',null,'+55 51 9666-3521','assafss@yahoo.com.br','São Paulo/SP',1,'essencial','Booking e Airbnb','contrato','WhatsApp','Receber contrato assinado e pagamento','2027-01-04 10:00 -03','Contrato com reembolso pro rata gerado; início 05/01/2027.'),
('Hostel Fortaleza',null,'+55 85 8480-3663',null,'Fortaleza/CE',24,'operacao','Booking, Airbnb','contrato','WhatsApp','Cobrar dados para o contrato',null,'Hostel com 7 quartos (5 privativos + 2 compartilhados), 24 leitos vendidos um a um; fatura ~R$ 15 mil/mês. Contrato enviado em 27/12.'),
('Tania',null,'+55 14 99776-2920',null,null,23,'operacao','Airbnb, Booking, Expedia, Decolar','contato','WhatsApp','Retomar após a ligação de 28/12',null,'Interesse em Manutenção Completa (R$ 850).'),
('Wellington','WSflats','+55 33 9105-1160',null,null,18,'operacao','Airbnb','contato','WhatsApp','Retomar após a ligação de 26/12',null,null),
('Silvia',null,'+55 81 8361-7002',null,null,4,'essencial',null,'contato','WhatsApp','Retomar após a ligação de 26/12',null,'3 imóveis o ano todo e 1 só no Carnaval.'),
('Consuêlo Coêlho',null,'+55 81 8663-2216',null,null,1,'essencial','Airbnb','contato','WhatsApp','Retomar após a ligação de 28/12',null,'Começando no Airbnb.'),
('Sérgio',null,'+55 31 9584-3199',null,null,3,'essencial','Airbnb','contato','WhatsApp','Remarcar a ligação',null,'Perdeu a call de 27/12 13h.'),
('Ricardo Ehrhardt',null,'+55 81 9793-2259',null,'Olinda/PE',1,'essencial','Airbnb','contato','WhatsApp','Retomar após a conversa de 28/12',null,null),
('Walter Willian',null,'+55 11 98167-3232',null,'Guarujá/SP',1,'essencial','Airbnb, Booking','contato','WhatsApp','Retomar após a ligação de 29/12',null,'Corretor de seguros; diarista própria.'),
('Marcelo Hirai Castro',null,'+55 19 99615-7353',null,null,1,'essencial',null,'contato','WhatsApp','Retomar após a ligação de 28/12',null,'Usa PriceLabs; equipe de limpeza própria (Padrão).'),
('Danuza',null,'+55 85 8854-9860',null,null,1,'essencial',null,'contato','WhatsApp','Retomar após a ligação de 28/12',null,null),
('Maria','Casa de hospedagem','+55 89 9432-2251',null,null,4,'essencial','Airbnb','contato','WhatsApp','Retomar após a ligação de 28/12',null,'2 casas + 2 em obra.'),
('Dani Vitor',null,'+55 21 96473-1816',null,null,2,'essencial','Airbnb','demo','WhatsApp','Ligação','2027-01-05 10:00 -03',null),
('Ezequiel de Camargo',null,'+55 41 9691-8702',null,null,null,null,null,'novo','WhatsApp','Contato a partir de 04/01','2027-01-04 10:00 -03',null),
('Margareth',null,'+55 27 98115-0250',null,null,1,'essencial','Airbnb, OLX','novo','WhatsApp','Retomar no início de janeiro','2027-01-06 10:00 -03',null),
('Turismo e Hospedagem Foz',null,'+55 45 9135-4346',null,'Foz do Iguaçu/PR',20,'operacao','Booking, Airbnb','contato','WhatsApp','Marcar ligação',null,null),
('Lead 20 imóveis',null,'+55 47 9724-1042',null,null,20,'operacao','Airbnb, Booking','contato','WhatsApp','Marcar ligação',null,'Lead grande.'),
('Pousada Potigua',null,'+55 21 99998-8033',null,null,11,'operacao',null,'contato','WhatsApp','Marcar ligação',null,null),
('Hotel Ilha dos Azulejos',null,'+55 98 8878-0303',null,'São Luís/MA',10,'operacao','Booking, Decolar, Airbnb, Expedia','contato','WhatsApp','Marcar ligação',null,'Também usa Agoda e outras (não prometer integração).'),
('Rosania',null,'+55 11 99805-9523',null,'Guriri (São Mateus/ES)',1,'essencial',null,'contato','WhatsApp','Marcar ligação',null,'Ainda sem plataforma.'),
('Casa Léo e Lia',null,'+55 22 98153-8043',null,'Arraial do Cabo/RJ',2,'essencial','Airbnb','contato','WhatsApp','Marcar ligação',null,'11 anos no Airbnb.'),
('Claudionor Simões',null,'+55 82 8178-9890',null,null,1,'essencial',null,'contato','WhatsApp','Ouvir os áudios e ligar',null,'Quer administração 100% (Manutenção Completa).'),
('Lead Brasília e Maceió',null,'+55 61 9981-1380',null,'Brasília/DF e Maceió/AL',5,'operacao',null,'novo','WhatsApp','Ligação (imóveis prontos em fevereiro)',null,null),
('Casas para Temporada',null,'+55 22 99101-4119',null,null,6,'operacao','Booking, Expedia, VRBO','perdido','WhatsApp',null,null,'Recusou em 25/12.')
) as v(nome, empresa, whatsapp, email, cidade, unidades, plano, canais, etapa, origem, proximo_passo, proximo_em, notas)
where not exists (select 1 from public.ah_vendas);

update public.ah_vendas set desconto_extra_pct = 30, manutencao_manual = 100 where empresa = 'Casa Iter Hostel & Base Trail';
update public.ah_vendas set documento = '786.306.491-00', endereco = 'Rua Luis Cardoso, 931, apto 303, Cachoeirinha/RS, CEP 94920-350',
  imoveis = 'Studio no Haus Mitre Residences, Rua Prof. Dr. José Marques da Cruz, 92, Brooklin, São Paulo/SP, unidade 1108',
  vencimento = 2, inicio = '2027-01-05', pagamento = 'pix' where nome = 'Sabrina Silveira Assaf' and documento is null;
select etapa, count(*) from public.ah_vendas group by 1 order by 1;
