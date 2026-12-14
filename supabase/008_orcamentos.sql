-- Espaço Sunset CRM · Orçamentos (propostas)
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.quotes (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.quotes enable row level security;

-- Toda a equipe ativa vê, cria e altera orçamentos; só a Diretoria apaga.
drop policy if exists "equipe le" on public.quotes;
create policy "equipe le" on public.quotes for select using (public.is_active_user());
drop policy if exists "equipe grava" on public.quotes;
create policy "equipe grava" on public.quotes for insert with check (public.is_active_user());
drop policy if exists "equipe altera" on public.quotes;
create policy "equipe altera" on public.quotes for update using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "diretoria apaga" on public.quotes;
create policy "diretoria apaga" on public.quotes for delete using (public.is_diretoria());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quotes') then
    alter publication supabase_realtime add table public.quotes;
  end if;
end $$;
