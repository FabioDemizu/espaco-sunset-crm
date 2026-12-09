-- Espaço Sunset CRM · Funil de vendas (interessados / orçamentos)
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.leads (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.leads enable row level security;

-- Toda a equipe ativa vê, cria, altera e apaga interessados.
drop policy if exists "equipe tudo" on public.leads;
create policy "equipe tudo" on public.leads for all
  using (public.is_active_user()) with check (public.is_active_user());

-- Atualização em tempo real.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leads') then
    alter publication supabase_realtime add table public.leads;
  end if;
end $$;
