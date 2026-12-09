// Função do servidor (Vercel) para a Diretoria criar usuários e gerar senhas provisórias.
// Usa a chave secreta do Supabase, que fica só no servidor (variável SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from '@supabase/supabase-js';

const ROLES = ['Comercial', 'Financeiro', 'Diretoria'];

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

/** Explica em português o que há de errado com a chave secreta, ou devolve ''. */
function checkServiceKey(key) {
  if (!key) return 'Na Vercel, falta a variável SUPABASE_SERVICE_ROLE_KEY. Cadastre-a e faça Redeploy.';
  if (/x{6,}/i.test(key) || key.includes('sua-chave')) return 'SUPABASE_SERVICE_ROLE_KEY está com o texto de exemplo. Cole a chave real (service_role ou Secret key) e faça Redeploy.';
  if (key.startsWith('sb_publishable_')) return 'SUPABASE_SERVICE_ROLE_KEY está com a chave pública (publishable). Use a Secret key (sb_secret_…) ou a service_role e faça Redeploy.';
  if (key.startsWith('sb_secret_')) return '';
  if (key.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
      if (payload.role === 'anon') return 'SUPABASE_SERVICE_ROLE_KEY está com a chave anon (pública). Use a chave service_role, logo abaixo dela no Supabase, e faça Redeploy.';
      if (payload.role !== 'service_role') return `SUPABASE_SERVICE_ROLE_KEY não é uma chave service_role (tipo: ${payload.role}).`;
      return '';
    } catch { return 'SUPABASE_SERVICE_ROLE_KEY parece cortada. Copie de novo pelo botão de copiar do Supabase.'; }
  }
  return 'SUPABASE_SERVICE_ROLE_KEY não parece uma chave do Supabase. Cole a service_role (eyJ…) ou a Secret key (sb_secret_…).';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });

  const url = normalizeUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const serviceKey = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url) return res.status(500).json({ error: 'Na Vercel, VITE_SUPABASE_URL está vazia ou inválida.' });
  const keyProblem = checkServiceKey(serviceKey);
  if (keyProblem) return res.status(500).json({ error: keyProblem });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Confere quem está chamando: precisa ser Diretoria ativa.
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sessão expirada. Clique em Sair e entre de novo.' });
  const { data: caller, error: callerErr } = await admin.auth.getUser(token);
  if (!caller?.user) {
    const m = String(callerErr?.message || '').toLowerCase();
    if (m.includes('api key') || m.includes('apikey') || callerErr?.status === 401 && !m.includes('jwt') && !m.includes('token')) {
      return res.status(500).json({ error: 'A chave SUPABASE_SERVICE_ROLE_KEY foi recusada pelo Supabase. Copie de novo a chave service_role (ou Secret key) do mesmo projeto e faça Redeploy.' });
    }
    return res.status(401).json({ error: `Sessão expirada. Clique em Sair e entre de novo. (${callerErr?.message || 'sem detalhe'})` });
  }
  const { data: me } = await admin.from('profiles').select('role, active').eq('id', caller.user.id).single();
  if (!me || me.role !== 'Diretoria' || !me.active) return res.status(403).json({ error: 'Apenas a Diretoria pode fazer isso.' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const validPw = (p) => typeof p === 'string' && p.length >= 8 && /\d/.test(p) && /[a-zA-Z]/.test(p);

  if (body.action === 'create') {
    const u = body.user || {};
    const email = String(u.email || '').trim().toLowerCase();
    if (!u.name || !email || !ROLES.includes(u.role) || !validPw(u.password)) {
      return res.status(400).json({ error: 'Dados do usuário incompletos ou senha fraca.' });
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password: u.password, email_confirm: true });
    if (error) return res.status(400).json({ error: error.message.includes('already') ? 'Já existe um usuário com este e-mail.' : error.message });
    const { error: pErr } = await admin.from('profiles').insert({
      id: data.user.id, name: u.name, email, role: u.role, active: true, must_change_password: true,
      ...(Array.isArray(u.hidden) && u.hidden.length ? { hidden_screens: u.hidden.filter((x) => typeof x === 'string').slice(0, 50) } : {}),
    });
    if (pErr) { await admin.auth.admin.deleteUser(data.user.id); return res.status(400).json({ error: pErr.message }); }
    return res.status(200).json({ ok: true });
  }

  if (body.action === 'reset') {
    if (!body.id || !validPw(body.password)) return res.status(400).json({ error: 'Senha provisória inválida.' });
    const { error } = await admin.auth.admin.updateUserById(body.id, { password: body.password });
    if (error) return res.status(400).json({ error: error.message });
    await admin.from('profiles').update({ must_change_password: true }).eq('id', body.id);
    return res.status(200).json({ ok: true });
  }

  if (body.action === 'email') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!body.id || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'E-mail inválido.' });
    const { data: old } = await admin.from('profiles').select('email').eq('id', body.id).single();
    if (!old) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (old.email === email) return res.status(200).json({ ok: true });
    const { data: dup } = await admin.from('profiles').select('id').eq('email', email).neq('id', body.id).maybeSingle();
    if (dup) return res.status(400).json({ error: 'Já existe um usuário com este e-mail.' });
    // Troca o e-mail de login (já confirmado) e depois o do perfil; se o perfil falhar, desfaz.
    const { error } = await admin.auth.admin.updateUserById(body.id, { email, email_confirm: true });
    if (error) return res.status(400).json({ error: /already|registered|exists/i.test(error.message) ? 'Já existe um usuário com este e-mail.' : error.message });
    const { error: pErr } = await admin.from('profiles').update({ email }).eq('id', body.id);
    if (pErr) { await admin.auth.admin.updateUserById(body.id, { email: old.email, email_confirm: true }); return res.status(400).json({ error: pErr.message }); }
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: 'Ação desconhecida.' });
}
