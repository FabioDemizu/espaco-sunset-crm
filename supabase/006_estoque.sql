-- Espaço Sunset CRM · Estoque (material de limpeza, descartáveis…)
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.stock (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.stock enable row level security;

-- Toda a equipe ativa vê e lança entradas/retiradas.
drop policy if exists "equipe tudo" on public.stock;
create policy "equipe tudo" on public.stock for all
  using (public.is_active_user()) with check (public.is_active_user());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock') then
    alter publication supabase_realtime add table public.stock;
  end if;
end $$;
