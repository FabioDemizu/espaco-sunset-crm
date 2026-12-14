import { supabaseClient } from './auth';
import { matchPlanilha } from '../../api/_meeventos.js';
import type { Client, Receivable } from './types';

/** O que a última sincronização com o Me Eventos fez (gravado pelo servidor em settings → meeventos). */
export interface MeSyncResult {
  ok: boolean;
  at: string;
  trigger: string;
  error?: string;
  fetched?: Record<'events' | 'financial' | 'clients' | 'budgets', number>;
  saved?: { clients: number; contracts: number; receivables: number; removed: number; planilha: number; leads?: number; catalog?: number };
  raw?: string;
  leadsNote?: string;
  leftovers?: { id: string; date: string; amount: number; name: string }[];
  conflicts?: string[];
}
export interface MeState { enabled: boolean; last?: MeSyncResult }
export interface Replaced { pl: string; me: string[] }

const NOT_PUBLISHED = 'A integração com o Me Eventos funciona só no sistema publicado (com Supabase).';

async function sb() {
  if (!supabaseClient) throw new Error(NOT_PUBLISHED);
  return supabaseClient;
}

async function token() {
  const c = await sb();
  let { data } = await c.auth.getSession();
  if (!data.session) data = (await c.auth.refreshSession()).data as typeof data;
  return data.session?.access_token ?? '';
}

async function setting<T>(key: string): Promise<T | null> {
  if (!supabaseClient) return null;
  const { data } = await (await sb()).from('settings').select('value').eq('key', key).maybeSingle();
  return (data?.value as T) ?? null;
}

export async function loadMeState(): Promise<MeState> {
  const v = await setting<Partial<MeState>>('meeventos');
  return { enabled: v?.enabled !== false, last: v?.last };
}

export async function setMeEnabled(enabled: boolean) {
  const c = await sb();
  const cur = await setting<Partial<MeState>>('meeventos');
  const { error } = await c.from('settings').upsert({ key: 'meeventos', value: { ...cur, enabled }, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Não foi possível salvar: ${error.message}`);
}

/** Roda a sincronização agora (leva de 30 s a 2 min por causa do limite de pedidos do Me Eventos). */
export async function syncMeEventos(): Promise<MeSyncResult> {
  const res = await fetch('/api/meeventos-sync', { method: 'POST', headers: { Authorization: `Bearer ${await token()}` } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `A sincronização falhou (erro ${res.status}).`);
  return json as MeSyncResult;
}

/** Modelo de orçamento (Produtos e Serviços do Me Eventos), com a descrição do que está incluso. */
export interface MeTemplate { id: string; name: string; price: number; details: string; category?: string }
export interface MeCatalog { at: string; items: MeTemplate[] }
/** Serviço de um orçamento do Me Eventos, já no formato do CRM. */
export interface MeBudgetItem { id: string; description: string; qty: number; price: number; details: string; meProductId?: string }
/** Uma das propostas de um orçamento do Me Eventos ("main" = a que bate com o valor do orçamento). */
export interface MeProposal { key: string; label: string; date: string; total: number; main: boolean; items: MeBudgetItem[] }

/** Modelos guardados pela última sincronização (sem chamar o Me Eventos). */
export const loadMeCatalog = () => setting<MeCatalog>('meeventos_catalog');

async function templates(body: Record<string, string>) {
  const res = await fetch('/api/meeventos-sync', { method: 'POST', headers: { Authorization: `Bearer ${supabaseClient ? await token() : ''}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `O Me Eventos não respondeu (erro ${res.status}).`);
  return json as { catalog: MeCatalog | null; proposals?: MeProposal[] };
}
/** Busca de novo os modelos no Me Eventos (botão "Atualizar"). */
export const refreshMeCatalog = async () => (await templates({ action: 'catalog' })).catalog;
/** Propostas (serviços, valores e descrições) de um orçamento feito no Me Eventos. */
export const fetchMeProposals = async (budgetId: string, value?: number) =>
  (await templates({ action: 'budget-items', budget: budgetId, value: String(value ?? '') })).proposals ?? [];

/** Baixa a cópia completa (tudo o que a API do Me Eventos devolveu) em um arquivo .json. */
export async function downloadMeBackup() {
  const c = await sb();
  const out: Record<string, unknown[]> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from('meeventos_raw').select('kind, data').order('kind').order('id').range(from, from + 999);
    if (error) throw new Error(/PGRST205|42P01/.test(error.code ?? '') ? 'Rode o arquivo supabase/004_meeventos.sql no Supabase e sincronize de novo.' : error.message);
    for (const r of data ?? []) (out[r.kind] ??= []).push(r.data);
    if (!data || data.length < 1000) break;
  }
  if (!Object.keys(out).length) throw new Error('A cópia ainda está vazia. Clique em "Sincronizar agora" primeiro.');
  const blob = new Blob([JSON.stringify({ origem: 'Me Eventos', baixadoEm: new Date().toISOString(), ...out }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `me-eventos-copia-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Ids das receitas da planilha que já foram trocadas por parcelas do Me Eventos (não entram de novo). */
export async function loadReplaced(): Promise<Replaced[]> {
  return (await setting<Replaced[]>('meeventos_replaced')) ?? [];
}

/**
 * Receitas da planilha de caixa que são o mesmo pagamento de uma parcela já recebida no Me Eventos.
 * Devolve os ids da planilha que NÃO devem ser importados.
 */
export function alreadyFromMe(receitas: { id: string; date: string; amount: number; name: string }[], receivables: Receivable[], clients: Client[], replaced: Replaced[]) {
  const skip = new Set(replaced.map((x) => x.pl));
  const used = new Set(replaced.flatMap((x) => x.me));
  const names = new Map(clients.map((c) => [c.id, c.name]));
  const paid = receivables.filter((r) => r.mePaid && r.paidAt && !used.has(r.id))
    .map((r) => ({ id: r.id, date: r.paidAt!, amount: r.paidAmount ?? r.amount, name: names.get(r.clientId ?? '') ?? '' }));
  for (const id of matchPlanilha(paid, receitas.filter((r) => !skip.has(r.id))).keys()) skip.add(id);
  return skip;
}
