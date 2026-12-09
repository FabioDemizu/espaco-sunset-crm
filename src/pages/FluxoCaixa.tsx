import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { contractTotal, useStore } from '../lib/store';
import { brl, todayISO } from '../lib/format';
import { FileSpreadsheet } from 'lucide-react';
import { Card, Empty, Modal, PageHeader, Select } from '../components/ui';
import ImportCaixa from '../components/ImportCaixa';

const monthLabel = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
const addMonths = (ym: string, n: number) => { const d = new Date(`${ym}-15T12:00:00`); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 7); };

export default function FluxoCaixa() {
  const { receivables, payables, contracts } = useStore();
  const now = todayISO().slice(0, 7);
  const [from, setFrom] = useState(addMonths(now, -2));
  const [imp, setImp] = useState(false);
  const [msg, setMsg] = useState('');
  const months = Array.from({ length: 6 }, (_, i) => addMonths(from, i));

  const rows = useMemo(() => months.map((m) => {
    const rec = receivables.filter((r) => r.due.startsWith(m));
    const pay = payables.filter((r) => r.due.startsWith(m));
    // Realizado conta pela data em que foi pago/recebido.
    const recDone = receivables.filter((r) => r.paidAt?.startsWith(m)).reduce((s, r) => s + (r.paidAmount ?? r.amount), 0);
    const payDone = payables.filter((r) => r.paidAt?.startsWith(m)).reduce((s, r) => s + (r.paidAmount ?? r.amount), 0);
    const recPlan = rec.reduce((s, r) => s + r.amount, 0);
    const payPlan = pay.reduce((s, r) => s + r.amount, 0);
    return { m, recPlan, payPlan, recDone, payDone };
  }), [months, receivables, payables]); // eslint-disable-line react-hooks/exhaustive-deps

  const max = Math.max(1, ...rows.flatMap((r) => [r.recPlan, r.payPlan]));

  // Resultado por evento: valor do contrato × custos lançados no evento.
  const events = contracts.filter((k) => k.status !== 'Cancelado' && k.eventDate.slice(0, 7) >= months[0] && k.eventDate.slice(0, 7) <= months[5])
    .map((k) => {
      const cost = payables.filter((p) => p.contractId === k.id).reduce((s, p) => s + p.amount, 0);
      const total = contractTotal(k);
      return { k, total, cost, result: total - cost };
    }).sort((a, b) => a.k.eventDate.localeCompare(b.k.eventDate));

  // Despesas por categoria no período.
  const cats = new Map<string, number>();
  payables.filter((p) => p.due.slice(0, 7) >= months[0] && p.due.slice(0, 7) <= months[5]).forEach((p) => cats.set(p.category, (cats.get(p.category) ?? 0) + p.amount));
  const catList = [...cats].sort((a, b) => b[1] - a[1]);
  const catTotal = catList.reduce((s, [, v]) => s + v, 0);

  return (
    <>
      <PageHeader title="Fluxo de Caixa" subtitle="Previsto (pelo vencimento) e realizado (pela data do pagamento), mês a mês"
        action={<div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => setImp(true)}><FileSpreadsheet className="h-4 w-4" /> Importar planilha de caixa</button>
          <Select className="w-auto" value={from} onChange={(e) => setFrom(e.target.value)}
            options={Array.from({ length: 25 }, (_, i) => addMonths(now, i - 12)).map((m) => ({ value: m, label: `A partir de ${monthLabel(m)}` }))} />
        </div>} />
      {msg && <p className="mb-4 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{msg}</p>}
      <Modal open={imp} size="wide" title="Importar planilha de caixa" onClose={() => setImp(false)}>
        {imp && <ImportCaixa onDone={(m) => { setImp(false); if (m) setMsg(m); }} />}
      </Modal>

      <Card title="Entradas × saídas previstas" className="mb-4">
        <div className="flex h-48 items-end gap-3">
          {rows.map((r) => (
            <div key={r.m} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div className="flex h-full w-full items-end justify-center gap-1">
                <div className="w-1/3 rounded-t bg-ok/70" style={{ height: `${(r.recPlan / max) * 100}%` }} title={`Entradas ${brl(r.recPlan)}`} />
                <div className="w-1/3 rounded-t bg-danger/60" style={{ height: `${(r.payPlan / max) * 100}%` }} title={`Saídas ${brl(r.payPlan)}`} />
              </div>
              <span className={clsx('text-xs capitalize', r.m === now ? 'font-bold text-primary' : 'text-muted')}>{monthLabel(r.m)}</span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-muted"><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-ok/70" /> Entradas</span><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-danger/60" /> Saídas</span></div>
      </Card>

      <div className="card mb-4 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line"><tr>
            <th className="th">Mês</th><th className="th text-right">Entradas previstas</th><th className="th text-right">Saídas previstas</th><th className="th text-right">Saldo previsto</th>
            <th className="th text-right">Recebido</th><th className="th text-right">Pago</th><th className="th text-right">Saldo realizado</th>
          </tr></thead>
          <tbody className="divide-y divide-line tabular">
            {rows.map((r) => (
              <tr key={r.m} className={r.m === now ? 'bg-primary/5' : ''}>
                <td className="td font-semibold capitalize">{monthLabel(r.m)}</td>
                <td className="td text-right text-ok">{brl(r.recPlan)}</td>
                <td className="td text-right text-danger">{brl(r.payPlan)}</td>
                <td className={clsx('td text-right font-semibold', r.recPlan - r.payPlan < 0 && 'text-danger')}>{brl(r.recPlan - r.payPlan)}</td>
                <td className="td text-right">{brl(r.recDone)}</td>
                <td className="td text-right">{brl(r.payDone)}</td>
                <td className={clsx('td text-right font-semibold', r.recDone - r.payDone < 0 && 'text-danger')}>{brl(r.recDone - r.payDone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Resultado por evento">
          {events.length ? (
            <table className="w-full text-sm">
              <thead><tr><th className="th">Evento</th><th className="th text-right">Contrato</th><th className="th text-right">Custos</th><th className="th text-right">Resultado</th></tr></thead>
              <tbody className="divide-y divide-line tabular">
                {events.map(({ k, total, cost, result }) => (
                  <tr key={k.id}>
                    <td className="td">nº {k.number} · {k.title || k.eventType}</td>
                    <td className="td text-right">{brl(total)}</td>
                    <td className="td text-right">{brl(cost)}</td>
                    <td className={clsx('td text-right font-semibold', result < 0 ? 'text-danger' : 'text-ok')}>{brl(result)}{total > 0 && <span className="ml-1 text-xs font-normal text-muted">{Math.round((result / total) * 100)}%</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty>Nenhum evento no período.</Empty>}
          <p className="mt-2 text-xs text-muted">Custos = contas a pagar ligadas ao evento.</p>
        </Card>
        <Card title="Despesas por categoria (período)">
          {catList.length ? (
            <ul className="space-y-2 text-sm">
              {catList.map(([c, v]) => (
                <li key={c}>
                  <div className="flex justify-between"><span>{c}</span><span className="tabular">{brl(v)}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-soft"><div className="h-full rounded-full bg-primary" style={{ width: `${(v / catTotal) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <Empty>Sem despesas no período.</Empty>}
        </Card>
      </div>
    </>
  );
}
