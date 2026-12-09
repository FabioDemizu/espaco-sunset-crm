-- Espaço Sunset CRM · Compromissos da agenda (visitas, degustações, reuniões, lembretes)
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.

create table if not exists public.appointments (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
alter table public.appointments enable row level security;

-- Toda a equipe ativa vê, cria, altera e apaga compromissos.
drop policy if exists "equipe tudo" on public.appointments;
create policy "equipe tudo" on public.appointments for all
  using (public.is_active_user()) with check (public.is_active_user());

-- Atualização em tempo real.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'appointments') then
    alter publication supabase_realtime add table public.appointments;
  end if;
end $$;
