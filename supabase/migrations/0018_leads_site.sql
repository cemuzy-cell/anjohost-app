-- Contatos deixados no formulário do site anjohost.com.br (prospects da Anjo Host). Só o master vê.
create table if not exists public.ah_leads_site (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nome text not null,
  pais text not null,
  canal text not null check (canal in ('whatsapp', 'telegram', 'email')),
  contato text not null,
  imoveis text not null,
  idioma text,
  pagina text,
  origem text,
  status text not null default 'novo' check (status in ('novo', 'em_contato', 'cliente', 'perdido')),
  observacoes text
);
create index if not exists ah_leads_site_created_idx on public.ah_leads_site (created_at desc);
alter table public.ah_leads_site enable row level security;
drop policy if exists "leads site: master" on public.ah_leads_site;
create policy "leads site: master" on public.ah_leads_site for all to authenticated
  using (public.is_master()) with check (public.is_master());
