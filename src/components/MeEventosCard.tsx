import { useEffect, useState } from 'react';
import { CloudDownload, Loader2, Power, RefreshCw } from 'lucide-react';
import { downloadMeBackup, loadMeState, setMeEnabled, syncMeEventos, type MeState, type MeSyncResult } from '../lib/meeventos';
import { brl, dateBR } from '../lib/format';
import { Card } from './ui';

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Configurações → integração com o Me Eventos (só a Diretoria vê esta tela). */
export default function MeEventosCard() {
  const [st, setSt] = useState<MeState | null>(null);
  const [busy, setBusy] = useState<'' | 'sync' | 'backup' | 'toggle'>('');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => { loadMeState().then(setSt).catch((e) => setErr((e as Error).message)); }, []);

  const run = async () => {
    setBusy('sync'); setErr('');
    try { const last = await syncMeEventos(); setSt((s) => ({ enabled: s?.enabled ?? true, last })); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  };
  const toggle = async () => {
    if (!st) return;
    if (st.enabled && !confirm('Desligar a sincronização com o Me Eventos?\n\nTudo o que já foi copiado continua no CRM (clientes, contratos, parcelas e a cópia completa). Use quando cancelar o plano do Me Eventos.')) return;
    setBusy('toggle'); setErr('');
    try { await setMeEnabled(!st.enabled); setSt({ ...st, enabled: !st.enabled }); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  };
  const backup = async () => {
    setBusy('backup'); setErr('');
    try { await downloadMeBackup(); } catch (e) { setErr((e as Error).message); } finally { setBusy(''); }
  };

  const last: MeSyncResult | undefined = st?.last;
  return (
    <Card title="Me Eventos" className="xl:col-span-3"
      action={<div className="flex flex-wrap gap-2">
        <button className="btn-outline h-9" disabled={!!busy} onClick={backup}>{busy === 'backup' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudDownload className="h-4 w-4" />} Baixar cópia completa</button>
        <button className="btn-outline h-9" disabled={!st || !!busy} onClick={toggle}><Power className="h-4 w-4" /> {st?.enabled === false ? 'Ligar sincronização' : 'Desligar sincronização'}</button>
        <button className="btn-primary h-9" disabled={!st || !st.enabled || !!busy} onClick={run}>{busy === 'sync' ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {busy === 'sync' ? 'Sincronizando… (até 2 min)' : 'Sincronizar agora'}</button>
      </div>}>
      <p className="mb-3 text-sm text-muted">
        Copia do Me Eventos para o CRM, todo dia às 6h e quando você clicar em <b className="text-fg">Sincronizar agora</b>: os <b className="text-fg">eventos</b> viram contratos,
        os <b className="text-fg">orçamentos</b> vão para o Funil de vendas, os <b className="text-fg">clientes</b> desses eventos entram em Clientes e as <b className="text-fg">parcelas</b> viram Contas a Receber (com as já pagas marcadas como recebidas).
        Receitas da planilha de caixa que eram o mesmo pagamento são trocadas pela parcela do Me Eventos, para não contar duas vezes.
        Também guarda uma <b className="text-fg">cópia completa</b> de tudo o que a API devolve (inclusive orçamentos). Ao cancelar o plano, clique em <b className="text-fg">Desligar sincronização</b>: tudo continua salvo no CRM.
      </p>
      {st?.enabled === false && <p className="mb-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">Sincronização desligada. Os dados já copiados continuam no CRM.</p>}
      {err && <p className="mb-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {last && (
        <div className={`rounded-lg p-3 text-sm ${last.ok ? 'bg-ok/10' : 'bg-danger/10'}`}>
          <p className={`font-semibold ${last.ok ? 'text-ok' : 'text-danger'}`}>{last.ok ? 'Última sincronização' : 'A última sincronização falhou'}: {when(last.at)} ({last.trigger})</p>
          {last.error && <p className="mt-1">{last.error}</p>}
          {last.ok && last.fetched && last.saved && (
            <p className="mt-1">
              Lidos no Me Eventos: {last.fetched.events} eventos, {last.fetched.financial} parcelas, {last.fetched.clients} clientes e {last.fetched.budgets} orçamentos.
              {' '}Gravados agora: {last.saved.contracts} contratos, {last.saved.clients} clientes, {last.saved.receivables} parcelas
              {last.saved.leads ? `, ${last.saved.leads} orçamentos no funil` : ''}{last.saved.services ? `, ${last.saved.services} serviços novos` : ''}{last.saved.removed ? `, ${last.saved.removed} parcelas apagadas no Me Eventos` : ''}{last.saved.planilha ? `, ${last.saved.planilha} receitas da planilha trocadas pelas do Me Eventos` : ''}.
              {!last.saved.contracts && !last.saved.clients && !last.saved.receivables && !last.saved.leads && ' Nada mudou desde a última vez.'}
            </p>
          )}
          {last.leadsNote && <p className="mt-1 text-warn">Funil: {last.leadsNote}</p>}
          {last.servicesNote && <p className="mt-1 text-warn">Serviços: {last.servicesNote}</p>}
          {last.raw && last.raw !== 'ok' && <p className="mt-1 text-warn">Cópia completa: {last.raw}</p>}
          {(last.conflicts?.length ?? 0) > 0 && <ul className="mt-2 list-disc pl-5 text-xs">{last.conflicts!.map((c) => <li key={c}>{c}</li>)}</ul>}
          {(last.leftovers?.length ?? 0) > 0 && (
            <div className="mt-2 text-xs">
              <button className="font-semibold text-primary" onClick={() => setOpen((v) => !v)}>
                {last.leftovers!.length} receitas da planilha com nome de cliente do Me Eventos, mas sem parcela igual (normalmente extras: vassourinha, frigobar, multa…). Conferir {open ? '▴' : '▾'}
              </button>
              {open && <ul className="mt-1 space-y-0.5">{last.leftovers!.map((l) => <li key={l.id}>{dateBR(l.date)} · {brl(l.amount)} · {l.name}</li>)}</ul>}
            </div>
          )}
        </div>
      )}
      {st && !last && <p className="text-sm text-muted">Ainda não sincronizou. Antes, cadastre o token na Vercel (veja o README) e clique em Sincronizar agora.</p>}
    </Card>
  );
}
