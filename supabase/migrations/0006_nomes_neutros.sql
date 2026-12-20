-- Tira do banco os nomes de sistemas antigos (renomeia colunas, tabelas, constraints, indices e valores de enum).
do $$
declare r record;
begin
  for r in select table_name t, column_name c from information_schema.columns
           where table_schema='public' and column_name ~ 'guesty|stays|suh|aahost' loop
    execute format('alter table public.%I rename column %I to %I', r.t, r.c, replace(replace(replace(replace(replace(replace(r.c,'suhcasa','anjohost'),'suhwork','operacao'),'suhprice','precificador'),'aahost','anjohost'),'guesty','pms'),'stays','canal'));
  end loop;
  for r in select cl.relname t, c.conname n from pg_constraint c join pg_class cl on cl.oid=c.conrelid
           join pg_namespace s on s.oid=c.connamespace where s.nspname='public' and c.conname ~ 'guesty|stays|suh|aahost' loop
    execute format('alter table public.%I rename constraint %I to %I', r.t, r.n, replace(replace(replace(replace(replace(replace(r.n,'suhcasa','anjohost'),'suhwork','operacao'),'suhprice','precificador'),'aahost','anjohost'),'guesty','pms'),'stays','canal'));
  end loop;
  for r in select indexname n from pg_indexes where schemaname='public' and indexname ~ 'guesty|stays|suh|aahost' loop
    execute format('alter index public.%I rename to %I', r.n, replace(replace(replace(replace(replace(replace(r.n,'suhcasa','anjohost'),'suhwork','operacao'),'suhprice','precificador'),'aahost','anjohost'),'guesty','pms'),'stays','canal'));
  end loop;
  for r in select t.typname ty, e.enumlabel l from pg_enum e join pg_type t on t.oid=e.enumtypid
           join pg_namespace s on s.oid=t.typnamespace where s.nspname='public' and e.enumlabel ~ 'guesty|stays|suh|aahost' loop
    execute format('alter type public.%I rename value %L to %L', r.ty, r.l, replace(replace(replace(replace(replace(replace(r.l,'suhcasa','anjohost'),'suhwork','operacao'),'suhprice','precificador'),'aahost','anjohost'),'guesty','pms'),'stays','canal'));
  end loop;
  for r in select table_name t from information_schema.tables
           where table_schema='public' and table_type='BASE TABLE' and table_name ~ 'guesty|stays|suh|aahost' loop
    execute format('alter table public.%I rename to %I', r.t, replace(replace(replace(replace(replace(replace(r.t,'suhcasa','anjohost'),'suhwork','operacao'),'suhprice','precificador'),'aahost','anjohost'),'guesty','pms'),'stays','canal'));
  end loop;
end $$;
