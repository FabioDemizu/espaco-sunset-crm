import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Role } from './types';

/**
 * Login individual.
 *
 * Dois modos, escolhidos automaticamente:
 * - Supabase (produção): ativo quando VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estão configuradas.
 *   Senhas ficam no Supabase; ninguém vê a senha de ninguém.
 * - Teste local: sem essas variáveis. Usuários ficam salvos neste navegador. Serve só para testar.
 */

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword?: boolean;
  /** Telas (rotas do menu) escondidas para este usuário pela Diretoria. */
  hidden?: string[];
}

export interface NewUser extends Omit<AppUser, 'id' | 'mustChangePassword'> { password: string }

interface AuthBackend {
  mode: 'supabase' | 'local';
  restore(): Promise<AppUser | null>;
  login(email: string, password: string): Promise<AppUser>;
  logout(): Promise<void>;
  changePassword(user: AppUser, current: string, next: string): Promise<AppUser>;
  listUsers(): Promise<AppUser[]>;
  createUser(u: NewUser): Promise<void>;
  updateUser(u: AppUser): Promise<void>;
  resetPassword(id: string, temp: string): Promise<void>;
  /** Troca o e-mail de acesso (a senha continua a mesma). */
  changeEmail(id: string, email: string): Promise<void>;
}

export const MIN_PASSWORD = 8;
const norm = (e: string) => e.trim().toLowerCase();

/* ------------------------------------------------------------------ */
/* Modo teste local                                                    */
/* ------------------------------------------------------------------ */

const LS_USERS = 'sunset-crm:users:v1';
const LS_SESSION = 'sunset-crm:session:v1';
export const DEMO_PASSWORD = 'sunset2026';

interface StoredUser extends AppUser { salt: string; hash: string }

async function hash(password: string, salt: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => b.toString(16).padStart(2, '0')).join('');

const DEMO_USERS: Omit<AppUser, 'id'>[] = [
  { name: 'Diretoria Sunset', email: 'diretoria@espacosunset.com.br', role: 'Diretoria', active: true },
  { name: 'Financeiro Sunset', email: 'financeiro@espacosunset.com.br', role: 'Financeiro', active: true },
  { name: 'Comercial Sunset', email: 'comercial@espacosunset.com.br', role: 'Comercial', active: true },
];

const strip = ({ salt: _s, hash: _h, ...u }: StoredUser): AppUser => u; // eslint-disable-line @typescript-eslint/no-unused-vars

class LocalBackend implements AuthBackend {
  mode = 'local' as const;

  private async all(): Promise<StoredUser[]> {
    try {
      const raw = localStorage.getItem(LS_USERS);
      if (raw) return JSON.parse(raw);
    } catch { /* recria abaixo */ }
    const seeded = await Promise.all(DEMO_USERS.map(async (u) => {
      const salt = newSalt();
      return { ...u, id: crypto.randomUUID(), salt, hash: await hash(DEMO_PASSWORD, salt) };
    }));
    this.save(seeded);
    return seeded;
  }
  private save(users: StoredUser[]) { try { localStorage.setItem(LS_USERS, JSON.stringify(users)); } catch { /* */ } }

  async restore() {
    let id: string | null = null;
    try { id = localStorage.getItem(LS_SESSION); } catch { /* */ }
    if (!id) return null;
    const u = (await this.all()).find((x) => x.id === id && x.active);
    return u ? strip(u) : null;
  }
  async login(email: string, password: string) {
    const u = (await this.all()).find((x) => norm(x.email) === norm(email));
    if (!u || u.hash !== (await hash(password, u.salt))) throw new Error('E-mail ou senha incorretos.');
    if (!u.active) throw new Error('Este usuário está desativado. Fale com a diretoria.');
    try { localStorage.setItem(LS_SESSION, u.id); } catch { /* */ }
    return strip(u);
  }
  async logout() { try { localStorage.removeItem(LS_SESSION); } catch { /* */ } }
  async changePassword(user: AppUser, current: string, next: string) {
    const users = await this.all();
    const u = users.find((x) => x.id === user.id);
    if (!u || u.hash !== (await hash(current, u.salt))) throw new Error('A senha atual está incorreta.');
    u.salt = newSalt(); u.hash = await hash(next, u.salt); u.mustChangePassword = false;
    this.save(users);
    return strip(u);
  }
  async listUsers() { return (await this.all()).map(strip); }
  async createUser(n: NewUser) {
    const users = await this.all();
    if (users.some((x) => norm(x.email) === norm(n.email))) throw new Error('Já existe um usuário com este e-mail.');
    const salt = newSalt();
    const { password, ...rest } = n;
    users.push({ ...rest, email: norm(n.email), id: crypto.randomUUID(), salt, hash: await hash(password, salt), mustChangePassword: true });
    this.save(users);
  }
  async updateUser(u: AppUser) {
    const users = await this.all();
    if (users.some((x) => x.id !== u.id && norm(x.email) === norm(u.email))) throw new Error('Já existe um usuário com este e-mail.');
    const i = users.findIndex((x) => x.id === u.id);
    if (i >= 0) users[i] = { ...users[i], ...u, email: norm(u.email) };
    this.save(users);
  }
  async changeEmail(id: string, email: string) {
    const users = await this.all();
    if (users.some((x) => x.id !== id && norm(x.email) === norm(email))) throw new Error('Já existe um usuário com este e-mail.');
    const u = users.find((x) => x.id === id);
    if (u) { u.email = norm(email); this.save(users); }
  }
  async resetPassword(id: string, temp: string) {
    const users = await this.all();
    const u = users.find((x) => x.id === id);
    if (!u) return;
    u.salt = newSalt(); u.hash = await hash(temp, u.salt); u.mustChangePassword = true;
    this.save(users);
  }
}

/* ------------------------------------------------------------------ */
/* Modo Supabase                                                       */
/* ------------------------------------------------------------------ */

interface ProfileRow {
  id: string; name: string; email: string; role: Role;
  active: boolean; must_change_password: boolean; hidden_screens?: string[] | null;
}
const fromRow = (r: ProfileRow): AppUser => ({
  id: r.id, name: r.name, email: r.email, role: r.role,
  active: r.active, mustChangePassword: r.must_change_password, hidden: r.hidden_screens ?? [],
});

class SupabaseBackend implements AuthBackend {
  mode = 'supabase' as const;
  readonly client: Promise<SupabaseClient>;
  constructor(url: string, key: string) {
    this.client = import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key));
  }
  private async profile(id: string) {
    const sb = await this.client;
    const { data, error } = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
    if (error) {
      await sb.auth.signOut();
      const missing = error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message);
      throw new Error(missing
        ? 'Login aceito, mas a tabela de usuários (profiles) não existe no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor.'
        : `Login aceito, mas não foi possível ler o perfil: ${error.message}`);
    }
    if (!data) {
      await sb.auth.signOut();
      throw new Error('Login aceito, mas este e-mail não tem perfil de acesso. Cadastre-o na tabela profiles (comando insert do schema.sql).');
    }
    const u = fromRow(data as ProfileRow);
    if (!u.active) { await sb.auth.signOut(); throw new Error('Este usuário está desativado. Fale com a diretoria.'); }
    return u;
  }
  private async api(body: unknown) {
    const sb = await this.client;
    let { data } = await sb.auth.getSession();
    if (!data.session) data = (await sb.auth.refreshSession()).data as typeof data;
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? 'Não foi possível concluir. Tente de novo.');
  }
  async restore() {
    const sb = await this.client;
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    try { return await this.profile(data.session.user.id); } catch { return null; }
  }
  async login(email: string, password: string) {
    const sb = await this.client;
    let res;
    try { res = await sb.auth.signInWithPassword({ email: norm(email), password }); }
    catch { throw new Error('Não foi possível conectar ao Supabase. Confira VITE_SUPABASE_URL na Vercel.'); }
    const { data, error } = res;
    if (error || !data.user) {
      const m = `${error?.message ?? ''} ${(error as { code?: string } | null)?.code ?? ''}`.toLowerCase();
      if (m.includes('not confirmed')) throw new Error('E-mail ainda não confirmado. No Supabase, em Authentication → Users, confirme o usuário (ou crie de novo marcando "Auto Confirm User").');
      if (m.includes('invalid api key') || m.includes('no api key') || m.includes('unregistered api key')) throw new Error('A chave VITE_SUPABASE_ANON_KEY foi recusada pelo Supabase. Confira se é do mesmo projeto que o VITE_SUPABASE_URL.');
      if (m.includes('fetch') || m.includes('network')) throw new Error('Não foi possível conectar ao Supabase. Confira VITE_SUPABASE_URL na Vercel.');
      if (m.includes('invalid login') || m.includes('invalid_credentials')) throw new Error('E-mail ou senha incorretos.');
      throw new Error(`O Supabase recusou o login: ${error?.message ?? 'motivo desconhecido'}`);
    }
    return this.profile(data.user.id);
  }
  async logout() { await (await this.client).auth.signOut(); }
  async changePassword(user: AppUser, current: string, next: string) {
    const sb = await this.client;
    const check = await sb.auth.signInWithPassword({ email: user.email, password: current });
    if (check.error) throw new Error('A senha atual está incorreta.');
    const { error } = await sb.auth.updateUser({ password: next });
    if (error) throw new Error('Não foi possível trocar a senha. Tente de novo.');
    await sb.rpc('mark_password_changed');
    return { ...user, mustChangePassword: false };
  }
  async listUsers() {
    const { data, error } = await (await this.client).from('profiles').select('*').order('name');
    if (error) throw new Error('Não foi possível carregar os usuários.');
    return (data as ProfileRow[]).map(fromRow);
  }
  async createUser(u: NewUser) { await this.api({ action: 'create', user: u }); }
  async updateUser(u: AppUser) {
    const { error } = await (await this.client).from('profiles')
      .update({ name: u.name, role: u.role, active: u.active, hidden_screens: u.hidden ?? [] }).eq('id', u.id);
    if (error) throw new Error(/hidden_screens/.test(error.message)
      ? 'Falta atualizar o banco: rode de novo o arquivo supabase/schema.sql no SQL Editor do Supabase.'
      : 'Não foi possível salvar o usuário.');
  }
  async resetPassword(id: string, temp: string) { await this.api({ action: 'reset', id, password: temp }); }
  async changeEmail(id: string, email: string) { await this.api({ action: 'email', id, email: norm(email) }); }
}

/* ------------------------------------------------------------------ */

const clean = (v?: string) => (v ?? '').trim().replace(/^['"`]+|['"`]+$/g, '').trim();

/**
 * Aceita o endereço do Supabase do jeito que for colado:
 * com ou sem https://, com barra ou /rest/v1 no fim, o link do painel
 * (supabase.com/dashboard/project/ID) ou só o ID do projeto.
 */
export function normalizeSupabaseUrl(raw?: string): string | null {
  let v = clean(raw);
  if (!v) return null;
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  if (/^[a-z0-9]{15,}$/i.test(v)) return `https://${v.toLowerCase()}.supabase.co`;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    return u.hostname.includes('.') ? u.origin : null;
  } catch { return null; }
}

/** Configuração presente, mas com valor inválido: mostra o problema em vez de quebrar. */
class MisconfiguredBackend implements AuthBackend {
  mode = 'supabase' as const;
  constructor(public problem: string) {}
  private fail(): never { throw new Error(this.problem); }
  async restore() { return null; }
  async login(): Promise<AppUser> { this.fail(); }
  async logout() {}
  async changePassword(): Promise<AppUser> { this.fail(); }
  async listUsers(): Promise<AppUser[]> { this.fail(); }
  async createUser() { this.fail(); }
  async updateUser() { this.fail(); }
  async resetPassword() { this.fail(); }
  async changeEmail() { this.fail(); }
}

const RAW_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const RAW_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

function pickBackend(): AuthBackend {
  if (!clean(RAW_URL) && !clean(RAW_KEY)) return new LocalBackend();
  const url = normalizeSupabaseUrl(RAW_URL);
  const key = clean(RAW_KEY).replace(/^bearer\s+/i, '').replace(/\s+/g, '');
  if (!url) return new MisconfiguredBackend('Configuração do Supabase inválida: VITE_SUPABASE_URL não é um endereço válido. Use o Project URL (https://SEU-ID.supabase.co) e publique de novo.');
  if (!key) return new MisconfiguredBackend('Configuração do Supabase incompleta: falta VITE_SUPABASE_ANON_KEY na Vercel.');
  if (/^sb_secret_/.test(key)) return new MisconfiguredBackend('VITE_SUPABASE_ANON_KEY está com a chave SECRETA (sb_secret_…). Troque pela chave publishable (sb_publishable_…) ou pela anon public (eyJ…). A secreta vai só em SUPABASE_SERVICE_ROLE_KEY.');
  if (/^https?:|supabase\.co/i.test(key)) return new MisconfiguredBackend('VITE_SUPABASE_ANON_KEY está com um endereço, não com a chave. Cole a chave publishable (sb_publishable_…) ou a anon public (eyJ…).');
  if (key.length < 30) return new MisconfiguredBackend('VITE_SUPABASE_ANON_KEY parece incompleta. Copie a chave inteira de novo pelo botão de copiar do Supabase.');
  return new SupabaseBackend(url, key);
}

export const backend: AuthBackend = pickBackend();
/** Código do projeto Supabase em uso (parte pública do endereço), para conferência na tela de login. */
export const supabaseProjectRef = backend instanceof SupabaseBackend ? (normalizeSupabaseUrl(RAW_URL) ?? '').replace(/^https:\/\//, '').split('.')[0] : '';
/** Conexão com o Supabase (null no modo de teste). */
export const supabaseClient: Promise<SupabaseClient> | null = backend instanceof SupabaseBackend ? backend.client : null;
export const configProblem = backend instanceof MisconfiguredBackend ? backend.problem : '';

interface AuthCtx {
  user: AppUser | null;
  ready: boolean;
  mode: AuthBackend['mode'];
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => { backend.restore().then(setUser).finally(() => setReady(true)); }, []);

  const value: AuthCtx = {
    user, ready, mode: backend.mode,
    login: async (e, p) => setUser(await backend.login(e, p)),
    logout: async () => { await backend.logout(); setUser(null); },
    changePassword: async (c, n) => { if (user) setUser(await backend.changePassword(user, c, n)); },
    refresh: useCallback(async () => setUser(await backend.restore()), []),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}

export function validatePassword(p: string) {
  if (p.length < MIN_PASSWORD) return `A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`;
  if (!/\d/.test(p) || !/[a-zA-Z]/.test(p)) return 'Use letras e números na senha.';
  return '';
}
