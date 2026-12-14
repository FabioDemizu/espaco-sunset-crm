-- Espaço Sunset CRM · Serviços (modelos de orçamento)
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.services (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.services enable row level security;

-- Toda a equipe ativa vê, cria e altera serviços (excluir na tela só esconde); só a Diretoria apaga de vez.
drop policy if exists "equipe le" on public.services;
create policy "equipe le" on public.services for select using (public.is_active_user());
drop policy if exists "equipe grava" on public.services;
create policy "equipe grava" on public.services for insert with check (public.is_active_user());
drop policy if exists "equipe altera" on public.services;
create policy "equipe altera" on public.services for update using (public.is_active_user()) with check (public.is_active_user());
drop policy if exists "diretoria apaga" on public.services;
create policy "diretoria apaga" on public.services for delete using (public.is_diretoria());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'services') then
    alter publication supabase_realtime add table public.services;
  end if;
end $$;
