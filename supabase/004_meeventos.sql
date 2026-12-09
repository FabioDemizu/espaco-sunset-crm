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
