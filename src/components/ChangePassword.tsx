import { useState } from 'react';
import { useAuth, validatePassword, MIN_PASSWORD } from '../lib/auth';
import { Field, Input } from './ui';

export default function ChangePassword({ onDone, firstAccess }: { onDone?: () => void; firstAccess?: boolean }) {
  const { changePassword } = useAuth();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [conf, setConf] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const v = validatePassword(next);
    if (v) return setErr(v);
    if (next !== conf) return setErr('A confirmação não é igual à nova senha.');
    if (next === cur) return setErr('A nova senha precisa ser diferente da atual.');
    setBusy(true);
    try { await changePassword(cur, next); setOk(true); setTimeout(() => onDone?.(), 900); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {firstAccess && <p className="rounded-md bg-warn/10 px-3 py-2 text-sm">Este é seu primeiro acesso. Crie uma senha pessoal para continuar.</p>}
      <Field label={firstAccess ? 'Senha provisória' : 'Senha atual'}>
        <Input id="pw-cur" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
      </Field>
      <Field label="Nova senha">
        <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
      </Field>
      <Field label="Confirme a nova senha">
        <Input id="pw-conf" type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} required />
      </Field>
      <p className="text-xs text-muted">Mínimo de {MIN_PASSWORD} caracteres, com letras e números.</p>
      {err && <p className="text-sm font-medium text-primary">{err}</p>}
      {ok && <p className="text-sm font-medium text-ok">Senha alterada.</p>}
      <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
    </form>
  );
}
