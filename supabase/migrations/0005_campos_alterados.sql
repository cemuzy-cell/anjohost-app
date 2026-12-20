-- Fila da Channex: cada alteracao leva so os campos que mudaram
alter table public.ch_sync_queue add column if not exists fields text[];
