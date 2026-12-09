import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { configProblem, DEMO_PASSWORD, supabaseProjectRef, useAuth } from '../lib/auth';
import ChangePassword from '../components/ChangePassword';
import { Field, Input } from '../components/ui';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg lg:flex-row">
      <div className="relative flex flex-col overflow-hidden bg-[#1e181c] text-white lg:w-[46%]">
        <div className="pointer-events-none absolute -bottom-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-gradient-to-b from-amber-400 via-primary to-accent opacity-80 blur-2xl" aria-hidden="true" />
        <div className="relative flex flex-1 flex-col justify-center gap-6 px-8 pb-10 pt-10 lg:px-14">
          <p className="font-display text-sm font-semibold uppercase tracking-[0.35em] text-white/60">Espaço</p>
          <p className="-mt-4 font-display text-5xl font-bold lg:text-6xl">Sunset</p>
          <p className="hidden max-w-sm text-sm text-white/70 lg:block">Clientes, contratos, agenda de eventos, contas a pagar e a receber num lugar só.</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-sm">{children}</div>
        <p className="mt-10 text-xs text-muted">Acesso restrito à equipe Espaço Sunset.</p>
      </div>
    </div>
  );
}

export default function Login() {
  const { login, mode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await login(email, password); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <Shell>
      <h1 className="font-display text-3xl font-bold">Entrar</h1>
      <p className="mt-1 text-sm text-muted">Use o e-mail e a senha que a diretoria cadastrou para você.</p>
      {configProblem && (
        <p className="mt-4 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary" role="alert">{configProblem}</p>
      )}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <Field label="E-mail">
          <Input id="login-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Senha">
          <Input id="login-pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {err && <p className="text-sm font-medium text-primary" role="alert">{err}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <p className="mt-4 text-xs text-muted">Esqueceu a senha? Peça à diretoria para gerar uma senha provisória.</p>
      {supabaseProjectRef && <p className="mt-6 text-[11px] text-muted/70">Projeto Supabase: <span className="font-mono">{supabaseProjectRef}</span></p>}

      {mode === 'local' && (
        <div className="mt-8 rounded-lg border border-dashed border-line p-4 text-xs text-muted">
          <p className="font-semibold text-fg">Modo de teste</p>
          <p className="mt-1">Usuários de exemplo, todos com a senha <b className="font-mono text-fg">{DEMO_PASSWORD}</b>:</p>
          <ul className="mt-2 space-y-1">
            {[['diretoria', 'Diretoria'], ['financeiro', 'Financeiro'], ['comercial', 'Comercial']].map(([u, r]) => (
              <li key={u}>
                <button type="button" className="font-mono text-fg underline-offset-2 hover:underline" onClick={() => { setEmail(`${u}@espacosunset.com.br`); setPassword(DEMO_PASSWORD); }}>
                  {u}@espacosunset.com.br
                </button> · {r}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Shell>
  );
}

export function FirstAccess() {
  const { user, logout } = useAuth();
  return (
    <Shell>
      <h1 className="font-display text-3xl font-bold">Olá, {user?.name.split(' ')[0]}</h1>
      <div className="mt-6"><ChangePassword firstAccess /></div>
      <button className="btn-ghost mt-3 w-full text-muted" onClick={logout}><LogOut className="h-4 w-4" /> Sair</button>
    </Shell>
  );
}
