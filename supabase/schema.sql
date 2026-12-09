-- Espaço Sunset CRM · banco de dados completo
-- Rode este arquivo uma vez no Supabase: SQL Editor → New query → cole tudo → Run.
-- Pode rodar de novo sem duplicar nada.

-- ------------------------------------------------------------------
-- USUÁRIOS E PERFIS
-- ------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null unique,
  role text not null check (role in ('Comercial', 'Financeiro', 'Diretoria')),
  active boolean not null default true,
  must_change_password boolean not null default true,
  hidden_screens text[] not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active;
$$;

create or replace function public.is_diretoria()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'Diretoria', false);
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() is not null;
$$;

create or replace function public.is_finance()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('Financeiro', 'Diretoria'), false);
$$;

drop policy if exists "ler perfis" on public.profiles;
create policy "ler perfis" on public.profiles for select using (id = auth.uid() or public.is_diretoria());

drop policy if exists "diretoria altera perfis" on public.profiles;
create policy "diretoria altera perfis" on public.profiles for update
  using (public.is_diretoria()) with check (public.is_diretoria());

create or replace function public.mark_password_changed()
returns void language sql security definer set search_path = public as $$
  update public.profiles set must_change_password = false where id = auth.uid();
$$;
grant execute on function public.mark_password_changed() to authenticated;

-- ------------------------------------------------------------------
-- DADOS. Cada registro guarda o conteúdo em "data" (json).
-- ------------------------------------------------------------------
create table if not exists public.clients     (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.suppliers   (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.contracts   (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.receivables (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.payables    (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.appointments (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.settings    (key text primary key, value jsonb not null, updated_at timestamptz not null default now());

alter table public.clients     enable row level security;
alter table public.suppliers   enable row level security;
alter table public.contracts   enable row level security;
alter table public.receivables enable row level security;
alter table public.payables    enable row level security;
alter table public.appointments enable row level security;
alter table public.settings    enable row level security;

-- Regras de acesso
--   Clientes, fornecedores e contratos: toda a equipe ativa lê e grava; só a Diretoria apaga.
--   Compromissos da agenda: toda a equipe ativa lê, grava e apaga.
--   Contas a receber e a pagar: só Financeiro e Diretoria.
--   Configurações (dados da empresa e cláusulas do contrato): todos leem, só a Diretoria altera.
do $$
declare t text;
begin
  foreach t in array array['clients', 'suppliers', 'contracts'] loop
    execute format('drop policy if exists "equipe le" on public.%I', t);
    execute format('create policy "equipe le" on public.%I for select using (public.is_active_user())', t);
    execute format('drop policy if exists "equipe grava" on public.%I', t);
    execute format('create policy "equipe grava" on public.%I for insert with check (public.is_active_user())', t);
    execute format('drop policy if exists "equipe altera" on public.%I', t);
    execute format('create policy "equipe altera" on public.%I for update using (public.is_active_user()) with check (public.is_active_user())', t);
    execute format('drop policy if exists "diretoria apaga" on public.%I', t);
    execute format('create policy "diretoria apaga" on public.%I for delete using (public.is_diretoria())', t);
  end loop;
  execute 'drop policy if exists "equipe tudo" on public.appointments';
  execute 'create policy "equipe tudo" on public.appointments for all using (public.is_active_user()) with check (public.is_active_user())';
  foreach t in array array['receivables', 'payables'] loop
    execute format('drop policy if exists "financeiro tudo" on public.%I', t);
    execute format('create policy "financeiro tudo" on public.%I for all using (public.is_finance()) with check (public.is_finance())', t);
  end loop;
end $$;

drop policy if exists "equipe le config" on public.settings;
-- O endereço secreto da agenda do Google (google_calendars) só a Diretoria lê; a equipe vê os eventos pelo servidor.
create policy "equipe le config" on public.settings for select using (public.is_active_user() and key <> 'google_calendars');
drop policy if exists "diretoria altera config" on public.settings;
create policy "diretoria altera config" on public.settings for all using (public.is_diretoria()) with check (public.is_diretoria());

-- Atualização em tempo real (todo mundo vê na hora o que o outro salvou).
do $$
declare t text;
begin
  foreach t in array array['clients', 'suppliers', 'contracts', 'receivables', 'payables', 'appointments', 'settings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------------
-- PRIMEIRO USUÁRIO (Diretoria)
-- 1. Authentication → Users → Add user → Create new user
--    (e-mail + senha, marque "Auto Confirm User").
-- 2. Troque o e-mail e o nome abaixo e rode:
--
-- insert into public.profiles (id, name, email, role, must_change_password)
-- select id, 'Seu Nome', email, 'Diretoria', false
-- from auth.users where email = 'seu-email@espacosunset.com.br';
-- ------------------------------------------------------------------
