-- Espaço Sunset CRM · Checklist de evento
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.checklists (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.checklists enable row level security;

-- Toda a equipe ativa vê e marca os itens.
drop policy if exists "equipe tudo" on public.checklists;
create policy "equipe tudo" on public.checklists for all
  using (public.is_active_user()) with check (public.is_active_user());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checklists') then
    alter publication supabase_realtime add table public.checklists;
  end if;
end $$;
