import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseClient } from './auth';
import { demoData, withCompanyDefaults } from './seed';
import { TABLES, type Company, type Data, type Table } from './types';

/**
 * Onde os dados ficam:
 * - Supabase (produção): tabelas com o conteúdo em "data" (json), compartilhadas pela equipe em tempo real.
 * - Teste local: tudo salvo neste navegador, começando com exemplos.
 */
export interface DataBackend {
  mode: 'supabase' | 'local';
  load(): Promise<Data>;
  save(table: Table, row: { id: string }): Promise<void>;
  /** Grava várias linhas de uma vez (importações). */
  saveMany(table: Table, rows: { id: string }[]): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  saveCompany(c: Company): Promise<void>;
  subscribe(onChange: () => void): () => void;
}

const LS = 'sunset-crm:data:v1';

class LocalData implements DataBackend {
  mode = 'local' as const;
  private read(): Data {
    try {
      const raw = localStorage.getItem(LS);
      if (raw) { const d = { ...demoData(), ...JSON.parse(raw) } as Data; d.company = withCompanyDefaults(d.company); return d; }
    } catch { /* recria */ }
    const d = demoData();
    this.write(d);
    return d;
  }
  private write(d: Data) { try { localStorage.setItem(LS, JSON.stringify(d)); } catch { /* */ } }
  async load() { return this.read(); }
  async save(table: Table, row: { id: string }) {
    const d = this.read();
    const list = d[table] as { id: string }[];
    const i = list.findIndex((x) => x.id === row.id);
    if (i >= 0) list[i] = row; else list.push(row);
    this.write(d);
  }
  async saveMany(table: Table, rows: { id: string }[]) {
    const d = this.read();
    const list = d[table] as { id: string }[];
    const at = new Map(list.map((x, i) => [x.id, i]));
    for (const row of rows) { const i = at.get(row.id); if (i !== undefined) list[i] = row; else { at.set(row.id, list.length); list.push(row); } }
    this.write(d);
  }
  async remove(table: Table, id: string) {
    const d = this.read();
    (d[table] as { id: string }[]) = (d[table] as { id: string }[]).filter((x) => x.id !== id);
    this.write(d);
  }
  async saveCompany(c: Company) { const d = this.read(); d.company = c; this.write(d); }
  subscribe() { return () => {}; }
}

function friendly(error: { code?: string; message: string }) {
  if (error.code === '42501' || /row-level security/i.test(error.message)) return 'Seu perfil não tem permissão para esta alteração.';
  if (/services/.test(error.message)) return 'Falta criar a tabela de serviços: rode o arquivo supabase/009_servicos.sql no SQL Editor do Supabase.';
  if (/quotes/.test(error.message)) return 'Falta criar a tabela de orçamentos: rode o arquivo supabase/008_orcamentos.sql no SQL Editor do Supabase.';
  if (/checklists/.test(error.message)) return 'Falta criar a tabela do checklist: rode o arquivo supabase/007_checklist.sql no SQL Editor do Supabase.';
  if (/stock/.test(error.message)) return 'Falta criar a tabela do estoque: rode o arquivo supabase/006_estoque.sql no SQL Editor do Supabase.';
  if (/leads/.test(error.message)) return 'Falta criar a tabela do funil de vendas: rode o arquivo supabase/005_funil.sql no SQL Editor do Supabase.';
  if (/appointments/.test(error.message)) return 'Falta criar a tabela de compromissos: rode o arquivo supabase/003_compromissos.sql no SQL Editor do Supabase.';
  if (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)) {
    return 'As tabelas ainda não existem no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor.';
  }
  return `Não foi possível salvar: ${error.message}`;
}

class SupabaseData implements DataBackend {
  mode = 'supabase' as const;
  constructor(private client: Promise<SupabaseClient>) {}

  private async all(sb: SupabaseClient, table: Table) {
    const rows: { data: unknown }[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('data').range(from, from + 999);
      if (error) {
        // Sem permissão (ex.: Comercial nas contas): só não carrega.
        if (error.code === '42501') return [];
        // Compromissos: tabela nova; enquanto o 003_compromissos.sql não for rodado, o resto funciona normalmente.
        // Funil de vendas: idem, até rodar o 005_funil.sql.
        if ((table === 'appointments' || table === 'leads' || table === 'stock' || table === 'checklists' || table === 'quotes' || table === 'services') && /PGRST205|42P01/.test(error.code ?? '')) return [];
        throw new Error(friendly(error));
      }
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return rows.map((r) => r.data);
  }

  async load(): Promise<Data> {
    const sb = await this.client;
    const lists = await Promise.all(TABLES.map((t) => this.all(sb, t)));
    const { data: s } = await sb.from('settings').select('value').eq('key', 'company').maybeSingle();
    const out = { company: withCompanyDefaults(s?.value as Company | undefined) } as Data;
    TABLES.forEach((t, i) => { (out[t] as unknown[]) = lists[i]; });
    return out;
  }

  async save(table: Table, row: { id: string }) {
    const sb = await this.client;
    const { error } = await sb.from(table).upsert({ id: row.id, data: row, updated_at: new Date().toISOString() });
    if (error) throw new Error(friendly(error));
  }

  async saveMany(table: Table, rows: { id: string }[]) {
    const sb = await this.client;
    const now = new Date().toISOString();
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb.from(table).upsert(rows.slice(i, i + 500).map((row) => ({ id: row.id, data: row, updated_at: now })));
      if (error) throw new Error(friendly(error));
    }
  }

  async remove(table: Table, id: string) {
    const sb = await this.client;
    const { error } = await sb.from(table).delete().eq('id', id);
    if (error) throw new Error(friendly(error));
  }

  async saveCompany(c: Company) {
    const sb = await this.client;
    const { error } = await sb.from('settings').upsert({ key: 'company', value: c, updated_at: new Date().toISOString() });
    if (error) throw new Error(friendly(error));
  }

  subscribe(onChange: () => void) {
    let stop = () => {};
    this.client.then((sb) => {
      const ch = sb.channel('sunset-dados');
      for (const t of [...TABLES, 'settings']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, onChange);
      ch.subscribe();
      stop = () => { sb.removeChannel(ch); };
    });
    return () => stop();
  }
}

export const dataBackend: DataBackend = supabaseClient ? new SupabaseData(supabaseClient) : new LocalData();
