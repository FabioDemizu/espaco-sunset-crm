import { useEffect, useState } from 'react';
import { Copy, KeyRound, Pencil, Plus } from 'lucide-react';
import { backend, useAuth, validatePassword, type AppUser, type NewUser } from '../lib/auth';
import { ROLES, type Role } from '../lib/types';
import { Badge, Empty, Field, Input, Modal, PageHeader, Select } from '../components/ui';
import { screensForRole } from '../components/Layout';

/** Senha provisória legível: 4 letras + 4 números. */
function tempPassword() {
  const L = 'abcdefghjkmnpqrstuvwxyz', D = '23456789';
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return Array.from({ length: 4 }, () => r(L)).join('') + Array.from({ length: 4 }, () => r(D)).join('');
}

const ROLE_HELP: Record<Role, string> = {
  Comercial: 'Clientes, contratos, agenda de eventos e fornecedores. Não vê contas a pagar e a receber.',
  Financeiro: 'Tudo do Comercial, mais contas a pagar, contas a receber e fluxo de caixa.',
  Diretoria: 'Acesso total, inclusive Usuários e Configurações. Abaixo dá para esconder telas também.',
};

/** Telas que o usuário pode ver: marcado = aparece no menu e abre; desmarcado = escondido e bloqueado. */
function ScreenPicker({ role, hidden, onChange }: { role: Role; hidden: string[]; onChange: (h: string[]) => void }) {
  const items = screensForRole(role);
  const all = items.map((n) => n.to);
  const shown = all.filter((t) => !hidden.includes(t)).length;
  const toggle = (to: string) => onChange(hidden.includes(to) ? hidden.filter((x) => x !== to) : [...hidden, to]);
  return (
    <fieldset className="rounded-lg border border-line p-3">
      <legend className="px-1 text-sm font-semibold">Telas que pode ver <span className="font-normal text-muted">({shown} de {all.length})</span></legend>
      <div className="grid gap-x-3 sm:grid-cols-2">
        {items.map((n) => (
          <label key={n.to} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={!hidden.includes(n.to)} onChange={() => toggle(n.to)} aria-label={`Pode ver ${n.label}`} />
            <n.icon className="h-3.5 w-3.5 text-muted" /> {n.label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted">Desmarcado: some do menu e não abre nem pelo link.</p>
    </fieldset>
  );
}

type Draft = NewUser & { id?: string };

function UserForm({ initial, onClose }: { initial: Draft; onClose: (msg?: { email: string; password?: string }) => void }) {
  const { user: me } = useAuth();
  const [u, setU] = useState<Draft>(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const isNew = !u.id;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setU((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!u.name.trim() || !u.email.trim()) return setErr('Preencha nome e e-mail.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email.trim())) return setErr('E-mail inválido.');
    if (isNew) { const v = validatePassword(u.password); if (v) return setErr(v); }
    setBusy(true);
    try {
      // Guarda só telas que o perfil acessa (trocar o perfil não deixa lixo).
      const allowed = new Set(screensForRole(u.role).map((n) => n.to));
      const clean = { ...u, name: u.name.trim(), hidden: (u.hidden ?? []).filter((t) => allowed.has(t)) };
      if (isNew) await backend.createUser(clean);
      else {
        const { password: _p, ...rest } = clean; // eslint-disable-line @typescript-eslint/no-unused-vars
        const email = u.email.trim().toLowerCase();
        if (email !== initial.email.trim().toLowerCase()) await backend.changeEmail(u.id!, email);
        await backend.updateUser({ ...rest, email } as AppUser);
      }
      onClose({ email: u.email, password: isNew ? u.password : undefined });
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome"><Input id="u-name" value={u.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="E-mail de acesso" hint={!isNew && u.email.trim().toLowerCase() !== initial.email.trim().toLowerCase()
          ? <span className="text-[11px] text-warn">{initial.id === me?.id ? 'A senha não muda. Depois de salvar, saia e entre com o e-mail novo.' : 'A senha não muda: a pessoa entra com o e-mail novo.'}</span> : undefined}>
          <Input id="u-email" type="email" value={u.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="Perfil">
          <Select id="u-role" value={u.role} options={ROLES} onChange={(e) => set('role', e.target.value as Role)} />
        </Field>
        {isNew && (
          <Field label="Senha provisória" hint={<button type="button" className="text-[11px] font-semibold text-primary" onClick={() => set('password', tempPassword())}>Gerar outra</button>}>
            <Input id="u-pw" value={u.password} onChange={(e) => set('password', e.target.value)} className="font-mono" />
          </Field>
        )}
        {!isNew && (
          <Field label="Situação">
            <Select id="u-active" value={u.active ? '1' : '0'} onChange={(e) => set('active', e.target.value === '1')}
              options={[{ value: '1', label: 'Ativo' }, { value: '0', label: 'Desativado (não consegue entrar)' }]} />
          </Field>
        )}
      </div>
      <p className="rounded-md bg-soft px-3 py-2 text-xs text-muted"><b className="text-fg">{u.role}:</b> {ROLE_HELP[u.role]}</p>
      <ScreenPicker role={u.role} hidden={u.hidden ?? []} onChange={(h) => set('hidden', h)} />
      {isNew && <p className="text-xs text-muted">No primeiro acesso, a pessoa entra com a senha provisória e cria a própria senha.</p>}
      {err && <p className="text-sm font-medium text-primary">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={() => onClose()}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Salvando…' : isNew ? 'Criar usuário' : 'Salvar'}</button>
      </div>
    </form>
  );
}

export default function Usuarios() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loadErr, setLoadErr] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [notice, setNotice] = useState<{ email: string; password: string; title: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState<AppUser | null>(null);
  const [copied, setCopied] = useState(false);

  const load = () => {  return backend.listUsers().then(setUsers).catch((e) => setLoadErr(e.message)); };
  useEffect(() => { load(); }, []);

  const doReset = async (u: AppUser) => {
    const pw = tempPassword();
    try { await backend.resetPassword(u.id, pw); setNotice({ email: u.email, password: pw, title: `Nova senha provisória de ${u.name}` }); load(); }
    catch (e) { setLoadErr((e as Error).message); }
    setConfirmReset(null);
  };

  const copy = async (t: string) => {
    try { await navigator.clipboard.writeText(t); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* seleção manual */ }
  };

  return (
    <>
      <PageHeader title="Usuários" subtitle={`${users.filter((u) => u.active).length} usuários ativos · cada pessoa entra com o próprio e-mail e senha`}
        action={<button className="btn-primary" onClick={() => setEditing({ name: '', email: '', role: 'Comercial', active: true, password: tempPassword() })}>
          <Plus className="h-4 w-4" /> Novo usuário</button>} />
      {loadErr && <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{loadErr}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line"><tr>{['Nome', 'E-mail', 'Perfil', 'Telas', 'Situação', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} className={u.active ? '' : 'opacity-60'}>
                <td className="td font-semibold">{u.name}{u.id === me?.id && <span className="ml-2 text-xs font-normal text-muted">(você)</span>}</td>
                <td className="td font-mono text-xs">{u.email}</td>
                <td className="td">{u.role}</td>
                <td className="td text-xs">{(() => { const all = screensForRole(u.role).map((n) => n.to); const n = all.filter((t) => !(u.hidden ?? []).includes(t)).length;
                  return n === all.length ? <span className="text-muted">Todas do perfil</span> : <span className="font-semibold text-warn">{n} de {all.length}</span>; })()}</td>
                <td className="td">{!u.active ? <Badge status="Inativo" /> : u.mustChangePassword
                  ? <span className="inline-flex rounded-full bg-warn/15 px-2.5 py-0.5 text-xs font-semibold text-warn">Aguardando 1º acesso</span>
                  : <Badge status="Ativo" />}</td>
                <td className="td">
                  <div className="flex justify-end gap-1.5">
                    <button className="btn-outline h-8 px-2.5 text-xs" onClick={() => setEditing({ ...u, password: '' })}><Pencil className="h-3.5 w-3.5" /> Editar</button>
                    {u.id !== me?.id && <button className="btn-ghost h-8 px-2.5 text-xs" onClick={() => setConfirmReset(u)}><KeyRound className="h-3.5 w-3.5" /> Nova senha</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!users.length && !loadErr && <div className="p-4"><Empty>Carregando usuários…</Empty></div>}
      </div>

      <Modal open={!!editing} title={editing?.id ? 'Editar usuário' : 'Novo usuário'} onClose={() => setEditing(null)}>
        {editing && <UserForm initial={editing} onClose={(r) => {
          setEditing(null); load();
          if (r?.password) setNotice({ email: r.email, password: r.password, title: 'Usuário criado' });
        }} />}
      </Modal>

      <Modal open={!!confirmReset} title="Gerar nova senha provisória" onClose={() => setConfirmReset(null)}>
        <p className="text-sm">A senha atual de <b>{confirmReset?.name}</b> deixa de funcionar. A pessoa vai entrar com a senha provisória e criar uma nova.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-outline" onClick={() => setConfirmReset(null)}>Cancelar</button>
          <button className="btn-primary" onClick={() => confirmReset && doReset(confirmReset)}>Gerar senha</button>
        </div>
      </Modal>

      <Modal open={!!notice} title={notice?.title ?? ''} onClose={() => setNotice(null)}>
        {notice && (() => {
          const msg = `Seu acesso ao CRM Espaço Sunset:\nE-mail: ${notice.email}\nSenha provisória: ${notice.password}\nNo primeiro acesso você vai criar sua própria senha.`;
          return (
            <div className="space-y-4">
              <p className="text-sm">Envie estes dados para a pessoa. A senha provisória não aparece de novo depois que você fechar esta janela.</p>
              <pre className="select-all whitespace-pre-wrap rounded-md bg-soft p-3 font-mono text-sm">{msg}</pre>
              <div className="flex justify-end gap-2">
                <button className="btn-outline" onClick={() => copy(msg)}><Copy className="h-4 w-4" /> {copied ? 'Copiado' : 'Copiar'}</button>
                <button className="btn-primary" onClick={() => setNotice(null)}>Pronto</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </>
  );
}
