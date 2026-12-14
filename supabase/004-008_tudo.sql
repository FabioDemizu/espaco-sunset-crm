-- Espaço Sunset CRM · tudo o que é novo (Me Eventos, Funil, Estoque, Checklist, Orçamentos) num arquivo só.
-- Supabase → SQL Editor → New query → cole tudo → Run. Pode rodar de novo sem problema.

-- ================= 004_meeventos.sql =================
-- Espaço Sunset CRM · Cópia de segurança do Me Eventos
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run). Pode rodar de novo sem problema.
--
-- A sincronização grava aqui TUDO o que a API do Me Eventos devolve (eventos, clientes, financeiro e orçamentos),
-- exatamente como veio. Assim, mesmo depois de cancelar o Me Eventos, nada se perde.
-- Só a Diretoria lê esta tabela; só o servidor (chave secreta) grava.

create table if not exists public.meeventos_raw (
  kind text not null,          -- events | clients | financial | budgets
  id text not null,
  data jsonb not null,
  synced_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table public.meeventos_raw enable row level security;

drop policy if exists "diretoria le" on public.meeventos_raw;
create policy "diretoria le" on public.meeventos_raw for select using (public.is_diretoria());

-- ================= 005_funil.sql =================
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

-- ================= 006_estoque.sql =================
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

-- ================= 007_checklist.sql =================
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

-- ================= 008_orcamentos.sql =================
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

