import { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { useStore } from '../lib/store';
import { brl, dateBR } from '../lib/format';
import { alreadyFromMe, loadReplaced, type Replaced } from '../lib/meeventos';
import { parseCaixa, toRecords, type CaixaEntry, type CaixaProblem, type SheetData, type SheetSummary } from '../lib/importCaixa';

const monthName = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');

interface Parsed { file: string; entries: CaixaEntry[]; summary: SheetSummary[]; skipped: string[]; problems: CaixaProblem[] }

/**
 * Importa a planilha de caixa (abas "JAN26 - RECEITA", "JAN26 - DESPESA"…).
 * Receitas viram contas recebidas; despesas viram contas pagas, com categoria sugerida.
 * Linhas já importadas antes ficam como estão (pode importar de novo todo mês).
 */
export default function ImportCaixa({ onDone }: { onDone: (msg?: string) => void }) {
  const { receivables, payables, clients, saveMany } = useStore();
  const [busy, setBusy] = useState<'' | 'lendo' | 'gravando'>('');
  const [err, setErr] = useState('');
  const [p, setP] = useState<Parsed | null>(null);
  const [showWarn, setShowWarn] = useState(false);

  const [replaced, setReplaced] = useState<Replaced[]>([]);
  useEffect(() => { loadReplaced().then(setReplaced).catch(() => {}); }, []);

  // Receitas da planilha que são o mesmo pagamento de uma parcela que já veio do Me Eventos: não entram de novo.
  const recIds = useMemo(() => new Set(receivables.map((r) => r.id)), [receivables]);
  const fromMe = useMemo(() => {
    const rec = (p?.entries ?? []).filter((e) => e.tipo === 'receita' && !recIds.has(e.id));
    return alreadyFromMe(rec.map((e) => ({ id: e.id, date: e.date, amount: e.amount, name: e.name })), receivables, clients, replaced);
  }, [p, recIds, receivables, clients, replaced]);
  const have = useMemo(() => new Set([...recIds, ...payables.map((r) => r.id), ...fromMe]), [recIds, payables, fromMe]);
  const fresh = useMemo(() => p?.entries.filter((e) => !have.has(e.id)) ?? [], [p, have]);
  const dupMe = useMemo(() => (p?.entries ?? []).filter((e) => fromMe.has(e.id) && !recIds.has(e.id)), [p, fromMe, recIds]);

  const months = useMemo(() => {
    const m = new Map<string, { rec: number; desp: number; n: number; novos: number }>();
    for (const e of p?.entries ?? []) {
      const k = e.date.slice(0, 7);
      const v = m.get(k) ?? { rec: 0, desp: 0, n: 0, novos: 0 };
      if (e.tipo === 'receita') v.rec += e.amount; else v.desp += e.amount;
      v.n++; if (!have.has(e.id)) v.novos++;
      m.set(k, v);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [p, have]);

  const read = async (f: File) => {
    setErr(''); setP(null); setBusy('lendo');
    try {
      const { default: readXlsx } = await import('read-excel-file/browser');
      const sheets = (await readXlsx(f)) as unknown as SheetData[];
      const r = parseCaixa(sheets);
      if (!r.entries.length) throw new Error('Não achei lançamentos. As abas precisam ter "RECEITA" ou "DESPESA" e o mês no nome (ex.: "NOV26 - DESPESA"), com as colunas DATA, VALOR e NOME.');
      setP({ file: f.name, ...r });
    } catch (e) {
      setErr((e as Error).message || 'Não consegui ler o arquivo. Ele precisa ser .xlsx.');
    } finally { setBusy(''); }
  };

  const importar = async () => {
    if (!p || !fresh.length) return;
    setBusy('gravando'); setErr('');
    try {
      const { receivables: rec, payables: pay } = toRecords(fresh, clients);
      if (rec.length) await saveMany('receivables', rec);
      if (pay.length) await saveMany('payables', pay);
      onDone(`Planilha importada: ${rec.length} receitas e ${pay.length} despesas novas.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(''); }
  };

  const warns = p?.entries.filter((e) => e.warn) ?? [];
  const tot = (t: CaixaEntry['tipo']) => fresh.filter((e) => e.tipo === t).reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-soft p-3 text-sm">
        <p className="font-semibold">Como baixar a planilha</p>
        <p className="mt-1 text-muted">No Google Planilhas: <b>Arquivo → Fazer download → Microsoft Excel (.xlsx)</b>. Depois escolha o arquivo aqui.
          Cada linha de RECEITA entra como conta <b>recebida</b> e cada linha de DESPESA como conta <b>paga</b>, na data da planilha.
          Pode importar de novo quando quiser: só entram as linhas novas.</p>
      </div>

      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line p-6 text-sm font-semibold text-primary hover:bg-soft">
        {busy === 'lendo' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
        {busy === 'lendo' ? 'Lendo a planilha…' : p ? `${p.file} · escolher outro arquivo` : 'Escolher a planilha (.xlsx)'}
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) read(f); }} />
      </label>

      {err && <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}

      {p && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Lançamentos na planilha</p><p className="text-xl font-bold">{p.entries.length}</p><p className="text-xs text-muted">{p.summary.length} abas lidas</p></div>
            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Receitas novas</p><p className="text-xl font-bold text-ok">{brl(tot('receita'))}</p><p className="text-xs text-muted">{fresh.filter((e) => e.tipo === 'receita').length} lançamentos</p></div>
            <div className="rounded-lg border border-line p-3"><p className="text-xs text-muted">Despesas novas</p><p className="text-xl font-bold text-danger">{brl(tot('despesa'))}</p><p className="text-xs text-muted">{fresh.filter((e) => e.tipo === 'despesa').length} lançamentos</p></div>
          </div>

          <div className="max-h-72 overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card"><tr><th className="th">Mês</th><th className="th text-right">Receitas</th><th className="th text-right">Despesas</th><th className="th text-right">Saldo</th><th className="th text-right">Novos</th></tr></thead>
              <tbody className="divide-y divide-line">
                {months.map(([m, v]) => (
                  <tr key={m}>
                    <td className="td capitalize">{monthName(m)}</td>
                    <td className="td tabular text-right text-ok">{brl(v.rec)}</td>
                    <td className="td tabular text-right text-danger">{brl(v.desp)}</td>
                    <td className="td tabular text-right font-semibold">{brl(v.rec - v.desp)}</td>
                    <td className="td tabular text-right">{v.novos ? `${v.novos} de ${v.n}` : <span className="text-muted">já importado</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {dupMe.length > 0 && (
            <p className="rounded-lg bg-soft p-3 text-sm">
              <b>{dupMe.length} receitas ({brl(dupMe.reduce((t, e) => t + e.amount, 0))})</b> não serão importadas porque são o mesmo pagamento de parcelas que já vieram do Me Eventos.
            </p>
          )}

          {(warns.length > 0 || p.problems.length > 0 || p.skipped.length > 0) && (
            <div className="rounded-lg bg-warn/10 p-3 text-sm">
              <button className="font-semibold text-warn" onClick={() => setShowWarn((v) => !v)}>
                {warns.length + p.problems.length} linha(s) para conferir{p.skipped.length ? ` · ${p.skipped.length} aba(s) ignorada(s)` : ''} {showWarn ? '▴' : '▾'}
              </button>
              {showWarn && (
                <ul className="mt-2 space-y-1 text-xs">
                  {p.problems.map((x) => <li key={`${x.sheet}${x.row}`}><b>{x.sheet}, linha {x.row}:</b> {x.text} (não será importada)</li>)}
                  {warns.map((e) => <li key={e.id}><b>{e.sheet}, linha {e.row}:</b> {e.name} · {brl(e.amount)} · {dateBR(e.date)} — {e.warn}</li>)}
                  {p.skipped.map((s) => <li key={s}>Aba "<b>{s}</b>" ignorada (não é de receita nem de despesa).</li>)}
                </ul>
              )}
              <p className="mt-1 text-xs text-muted">Essas linhas entram assim mesmo, com uma observação "Conferir" na conta; dá para ajustar depois em Contas a Pagar/Receber.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {!fresh.length && <p className="mr-auto text-sm text-muted">Tudo desta planilha já está no CRM.</p>}
            <button className="btn-outline" onClick={() => onDone()}>Cancelar</button>
            <button className="btn-primary" disabled={!fresh.length || !!busy} onClick={importar}>
              {busy === 'gravando' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              {busy === 'gravando' ? 'Importando…' : `Importar ${fresh.length} lançamentos`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
