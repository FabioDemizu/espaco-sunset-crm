-- Espaço Sunset CRM · Agenda do Google
-- Rode uma vez no Supabase (SQL Editor → New query → cole → Run).
-- Protege o endereço secreto da agenda do Google: só a Diretoria lê.
-- A equipe continua vendo os eventos na tela Agenda (eles passam pelo servidor).

drop policy if exists "equipe le config" on public.settings;
create policy "equipe le config" on public.settings for select
  using (public.is_active_user() and key <> 'google_calendars');
