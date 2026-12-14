// Função do servidor (Vercel): copia do Me Eventos para o CRM os eventos (viram contratos), os clientes e as
// parcelas (viram contas a receber), e guarda uma cópia completa do que a API devolveu na tabela meeventos_raw.
// Roda sozinha 1x por dia (vercel.json → crons) e pelo botão "Sincronizar agora" em Configurações.
//
// Variáveis na Vercel:
//   MEEVENTOS_TOKEN  token da API (Me Eventos → Loja de Apps → API Me Eventos)
//   MEEVENTOS_URL    endereço do sistema (padrão https://app6.meeventos.com.br/espacosunset)
//   CRON_SECRET      qualquer texto longo; a Vercel usa para chamar a sincronização diária
import { createClient } from '@supabase/supabase-js';
import { API_PATH, mapBudgetProposals, mapCatalog, planLeads, planSync } from './_meeventos.js';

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
/** Aceita "https://app6.meeventos.com.br/espacosunset/index.php?p=…" e devolve "https://app6.meeventos.com.br/espacosunset". */
function meBase(raw) {
  const v = clean(raw) || 'https://app6.meeventos.com.br/espacosunset';
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    const path = u.pathname.replace(/\/(index\.php.*|api\/.*)?$/i, '').replace(/\/+$/, '');
    return `${u.origin}${path}`;
  } catch { return ''; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class MeError extends Error {}

/** Busca todas as páginas de um endpoint, respeitando o limite de 50 pedidos por minuto. */
async function fetchAll(base, token, endpoint, deadline, query = '') {
  const out = [];
  for (let page = 1; ; page++) {
    let res; let tries = 0;
    for (;;) {
      if (Date.now() > deadline) throw new MeError('A sincronização demorou demais e foi interrompida. Tente de novo em alguns minutos.');
      res = await fetch(`${base}${API_PATH}/${endpoint}?${query}limit=200&page=${page}&sort=asc`, { headers: { Authorization: token, Accept: 'application/json' } });
      if (res.status === 429 && tries++ < 3) { await sleep((Number(res.headers.get('Rate-Limit-Reset')) || 60) * 1000 + 500); continue; }
      if (res.status >= 500 && tries++ < 2) { await sleep(3000); continue; }
      break;
    }
    if (res.status === 401 || res.status === 403) throw new MeError('O Me Eventos recusou o token. Gere um novo em Me Eventos → Loja de Apps → API Me Eventos e atualize MEEVENTOS_TOKEN na Vercel. (Se o plano foi cancelado, desligue a sincronização: os dados já copiados continuam no CRM.)');
    if (res.status === 404) throw new MeError(`Endereço da API não encontrado (${base}${API_PATH}/${endpoint}). Confira MEEVENTOS_URL na Vercel.`);
    if (!res.ok) throw new MeError(`O Me Eventos respondeu com erro ${res.status} em "${endpoint}".`);
    const json = await res.json().catch(() => null);
    if (!json || !Array.isArray(json.data)) throw new MeError(`Resposta inesperada do Me Eventos em "${endpoint}".`);
    out.push(...json.data);
    const total = Number(json.pagination?.total_page) || 1;
    if (page >= total || !json.data.length) break;
    if (res.headers.get('Rate-Limit-Remaining') === '0') await sleep((Number(res.headers.get('Rate-Limit-Reset')) || 60) * 1000 + 500);
  }
  return out;
}

async function readAll(admin, table) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from(table).select('data').range(from, from + 999);
    if (error) throw new Error(`Supabase (${table}): ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows.map((r) => r.data);
}

async function upsertRows(admin, table, rows) {
  const now = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from(table).upsert(rows.slice(i, i + 500).map((r) => ({ id: r.id, data: r, updated_at: now })));
    if (error) throw new Error(`Supabase (${table}): ${error.message}`);
  }
}

async function removeRows(admin, table, ids) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await admin.from(table).delete().in('id', ids.slice(i, i + 200));
    if (error) throw new Error(`Supabase (${table}): ${error.message}`);
  }
}

async function getSetting(admin, key) {
  const { data } = await admin.from('settings').select('value').eq('key', key).maybeSingle();
  return data?.value ?? null;
}
const setSetting = (admin, key, value) => admin.from('settings').upsert({ key, value, updated_at: new Date().toISOString() });

export async function runSync(admin, { base, token, trigger }) {
  const deadline = Date.now() + 270_000;
  const started = new Date().toISOString();
  const state = (await getSetting(admin, 'meeventos')) ?? {};
  try {
    const me = {};
    for (const ep of ['events', 'financial', 'clients', 'budgets', 'products-services']) me[ep] = await fetchAll(base, token, ep, deadline);
    if (!me.events.length && !me.financial.length) throw new MeError('O Me Eventos devolveu tudo vazio. Nada foi alterado no CRM.');
    // Modelos de orçamento (Produtos e Serviços), com a descrição do que está incluso.
    if (me['products-services'].length) await setSetting(admin, 'meeventos_catalog', { at: started, items: mapCatalog(me['products-services']) });

    // 1) Cópia completa, como veio (para não perder nada se o plano for cancelado).
    let raw = 'ok';
    for (const [kind, list] of Object.entries(me)) {
      for (let i = 0; i < list.length && raw === 'ok'; i += 500) {
        const { error } = await admin.from('meeventos_raw').upsert(list.slice(i, i + 500).map((d) => ({ kind, id: String(d.id), data: d, synced_at: started })));
        if (error) raw = /PGRST205|42P01/.test(error.code ?? '') ? 'Rode o arquivo supabase/004_meeventos.sql no Supabase para guardar a cópia completa.' : error.message;
      }
    }

    // 2) Clientes, contratos e contas a receber do CRM.
    const crm = { clients: await readAll(admin, 'clients'), contracts: await readAll(admin, 'contracts'), receivables: await readAll(admin, 'receivables') };
    const replaced = (await getSetting(admin, 'meeventos_replaced')) ?? [];
    const plan = planSync(me, crm, { replaced });
    // Segurança: se a API de repente devolver bem menos do que já existe, não apaga nada.
    const existingMe = crm.receivables.filter((r) => r.mePaid !== undefined || /^me-e-.*:f\d+$/.test(r.id)).length;
    const removes = me.financial.length >= existingMe * 0.8 ? plan.receivableRemoves : [];

    await upsertRows(admin, 'clients', plan.clients);
    await upsertRows(admin, 'contracts', plan.contracts);
    await upsertRows(admin, 'receivables', plan.receivables);
    await removeRows(admin, 'receivables', [...removes, ...plan.planilhaRemoves]);
    if (plan.planilhaRemoves.length) await setSetting(admin, 'meeventos_replaced', plan.replaced);

    // 3) Orçamentos → funil de vendas (tabela leads; se ainda não existe, só avisa).
    let leads = 0; let leadsNote = '';
    try {
      const contracts = [...crm.contracts.filter((c) => !plan.contracts.some((k) => k.id === c.id)), ...plan.contracts];
      const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
      const clients = [...crm.clients.filter((c) => !plan.clients.some((k) => k.id === c.id)), ...plan.clients];
      const rows = planLeads(me.budgets, await readAll(admin, 'leads'), contracts, today, clients);
      await upsertRows(admin, 'leads', rows);
      leads = rows.length;
    } catch (e) {
      leadsNote = /leads/.test(e.message) && /exist|find|schema/i.test(e.message) ? 'Rode o arquivo supabase/005_funil.sql no Supabase para os orçamentos entrarem no Funil de vendas.' : e.message;
    }

    const result = {
      ok: true, at: new Date().toISOString(), trigger,
      fetched: Object.fromEntries(Object.entries(me).map(([k, v]) => [k, v.length])),
      saved: { clients: plan.clients.length, contracts: plan.contracts.length, receivables: plan.receivables.length, removed: removes.length, planilha: plan.planilhaRemoves.length, leads, catalog: me['products-services'].length },
      raw, leadsNote, leftovers: plan.leftovers, conflicts: plan.conflicts,
    };
    await setSetting(admin, 'meeventos', { ...state, enabled: state.enabled ?? true, last: result });
    return result;
  } catch (e) {
    const result = { ok: false, at: new Date().toISOString(), trigger, error: e instanceof MeError ? e.message : `Erro na sincronização: ${e.message}` };
    await setSetting(admin, 'meeventos', { ...state, enabled: state.enabled ?? true, last: result });
    return result;
  }
}

/** Atualiza os modelos (Produtos e Serviços) e, se pedido, devolve os itens de um orçamento do Me Eventos. */
export async function readTemplates(admin, { base, token, action, budget, value }) {
  const deadline = Date.now() + 60_000;
  let saved = await getSetting(admin, 'meeventos_catalog');
  // Os modelos mudam pouco: busca de novo só quando pedido, ou se a cópia tem mais de 1 hora.
  if (action === 'catalog' || !saved?.items?.length || Date.now() - Date.parse(saved.at) > 3600_000) {
    const items = mapCatalog(await fetchAll(base, token, 'products-services', deadline));
    if (items.length) { saved = { at: new Date().toISOString(), items }; await setSetting(admin, 'meeventos_catalog', saved); }
  }
  const catalog = saved?.items ?? [];
  if (action !== 'budget-items') return { catalog: saved };
  const id = String(budget ?? '').replace(/\D/g, '');
  if (!id) throw new MeError('Orçamento do Me Eventos não informado.');
  const proposals = mapBudgetProposals(await fetchAll(base, token, 'orders', deadline, `idorcamento=${id}&field_sort=ordem&`), catalog, value);
  return { catalog: saved, proposals };
}

export default async function handler(req, res) {
  const url = normalizeUrl(process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
  const serviceKey = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !serviceKey) return res.status(500).json({ error: 'Configuração do Supabase incompleta na Vercel.' });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = clean(process.env.MEEVENTOS_TOKEN);
  const base = meBase(process.env.MEEVENTOS_URL);
  const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

  // Chamada diária da Vercel (cron).
  if (req.method === 'GET') {
    const secret = clean(process.env.CRON_SECRET);
    if (!secret || auth !== secret) return res.status(401).json({ error: 'Não autorizado.' });
    const state = (await getSetting(admin, 'meeventos')) ?? {};
    if (state.enabled === false) return res.status(200).json({ skipped: 'Sincronização desligada em Configurações.' });
    if (!token) return res.status(200).json({ skipped: 'MEEVENTOS_TOKEN não cadastrado.' });
    return res.status(200).json(await runSync(admin, { base, token, trigger: 'automática' }));
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
  if (!auth) return res.status(401).json({ error: 'Sessão expirada. Saia e entre de novo.' });
  const { data: caller } = await admin.auth.getUser(auth);
  if (!caller?.user) return res.status(401).json({ error: 'Sessão expirada. Saia e entre de novo.' });
  const { data: me } = await admin.from('profiles').select('role, active, name').eq('id', caller.user.id).single();
  if (!me || !me.active) return res.status(403).json({ error: 'Usuário sem acesso.' });

  // Modelos e itens de orçamento: qualquer usuário ativo pode buscar (só leitura no Me Eventos).
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  if (body.action === 'catalog' || body.action === 'budget-items') {
    if (!token) return res.status(400).json({ error: 'Falta cadastrar o token do Me Eventos na Vercel (MEEVENTOS_TOKEN).' });
    try {
      return res.status(200).json(await readTemplates(admin, { base, token, action: body.action, budget: body.budget, value: body.value }));
    } catch (e) {
      return res.status(e instanceof MeError ? 400 : 500).json({ error: e instanceof MeError ? e.message : `Erro ao buscar no Me Eventos: ${e.message}` });
    }
  }

  if (me.role !== 'Diretoria') return res.status(403).json({ error: 'Apenas a Diretoria pode sincronizar o Me Eventos.' });
  if (!token) return res.status(400).json({ error: 'Falta cadastrar o token: na Vercel, Settings → Environment Variables → MEEVENTOS_TOKEN, depois Redeploy.' });
  if (!base) return res.status(400).json({ error: 'MEEVENTOS_URL inválida na Vercel.' });
  return res.status(200).json(await runSync(admin, { base, token, trigger: `manual (${me.name})` }));
}
