// Função do servidor (Vercel): busca as agendas do Google cadastradas em Configurações
// e devolve os eventos para a tela Agenda. O navegador não consegue buscar direto no Google.
import { createClient } from '@supabase/supabase-js';
import { isGoogleIcsUrl, parseIcs } from './_ics.js';

const clean = (v) => String(v || '').trim().replace(/^['"`]+|['"`]+$/g, '').trim();
function normalizeUrl(raw) {
  let v = clean(raw);
  if (!v) return '';
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (/^[a-z0-9]{15,}$/i.test(v)) return `https://${v.toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try { return new URL(v).origin; } catch { return ''; }
}
const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

async function fetchIcs(url) {
  const res = await fetch(url, { headers: { Accept: 'text/calendar' }, redirect: 'follow' });
  if (!res.ok) {
    throw new Error(res.status === 404 || res.status === 403
      ? 'O Google recusou o endereço. Copie de novo o "Endereço secreto no formato iCal" (ele muda se for redefinido).'
      : `O Google respondeu com erro ${res.status}.`);
  }
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('O endereço não devolveu uma agenda. Use o "Endereço secreto no formato iCal".');
  return text;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  const url = normalizeUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const serviceKey = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey) return res.status(500).json({ error: 'Configuração do Supabase incompleta na Vercel.' });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sessão expirada. Saia e entre de novo.' });
  const { data: caller } = await admin.auth.getUser(token);
  if (!caller?.user) return res.status(401).json({ error: 'Sessão expirada. Saia e entre de novo.' });
  const { data: me } = await admin.from('profiles').select('role, active').eq('id', caller.user.id).single();
  if (!me?.active) return res.status(403).json({ error: 'Usuário sem acesso.' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const from = isoDate(body.from) ? body.from : new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10);
  const to = isoDate(body.to) ? body.to : new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);

  // Teste de um endereço novo (tela Configurações, só Diretoria), antes de salvar.
  if (body.test) {
    if (me.role !== 'Diretoria') return res.status(403).json({ error: 'Apenas a Diretoria pode fazer isso.' });
    if (!isGoogleIcsUrl(body.test)) return res.status(400).json({ error: 'Endereço inválido. Ele começa com https://calendar.google.com/calendar/ical/ e termina com .ics' });
    try {
      const events = parseIcs(await fetchIcs(clean(body.test)), from, to);
      return res.status(200).json({ ok: true, count: events.length, next: events.find((e) => e.date >= new Date().toISOString().slice(0, 10)) ?? null });
    } catch (e) { return res.status(400).json({ error: e.message }); }
  }

  const { data: s } = await admin.from('settings').select('value').eq('key', 'google_calendars').maybeSingle();
  const calendars = Array.isArray(s?.value) ? s.value : [];
  const results = await Promise.all(calendars.filter((c) => isGoogleIcsUrl(c.url)).map(async (c) => {
    try {
      const events = parseIcs(await fetchIcs(clean(c.url)), from, to);
      return { id: c.id, events: events.map((e) => ({ ...e, calendarId: c.id })) };
    } catch (e) { return { id: c.id, error: e.message, events: [] }; }
  }));
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    calendars: calendars.map((c) => ({ id: c.id, name: c.name, color: c.color })),
    events: results.flatMap((r) => r.events),
    errors: results.filter((r) => r.error).map((r) => ({ id: r.id, error: r.error })),
  });
}
