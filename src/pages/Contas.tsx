import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Copy, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { dueStatus, newId, useStore } from '../lib/store';
import { brl, dateBR, plusDaysISO, todayISO } from '../lib/format';
import { PAY_METHODS, PAYABLE_CATEGORIES, type Payable, type Receivable } from '../lib/types';
import { Badge, Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, Stat, TextArea } from '../components/ui';

export type Kind = 'receber' | 'pagar';
export type Entry = Receivable & Payable;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const month = (iso: string) => iso.slice(0, 7);
const monthLabel = (ym: string) => { const t = new Date(`${ym}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };

export function EntryForm({ kind, initial, isNew, onDone }: { kind: Kind; initial: Entry; isNew: boolean; onDone: () => void }) {
  const { save, clients, suppliers, contracts, clientById } = useStore();
  const [e, setE] = useState<Entry>(initial);
  const [repeat, setRepeat] = useState(1);
  const [err, setErr] = useState('');
  const set = <K extends keyof Entry>(k: K, v: Entry[K]) => setE((p) => ({ ...p, [k]: v }));
  const table = kind === 'receber' ? 'receivables' : 'payables';

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!e.description.trim()) return setErr('Preencha a descrição.');
    if (!e.due) return setErr('Preencha o vencimento.');
    if (!e.amount) return setErr('Preencha o valor.');
    const { category, supplierId, payee, ...common } = e;
    const base = (kind === 'receber' ? { ...common } : { ...common, category, supplierId, payee }) as Entry;
    base.description = e.description.trim();
    const n = isNew ? Math.max(1, Math.min(60, repeat)) : 1;
    for (let i = 0; i < n; i++) {
      const d = new Date(`${e.due}T12:00:00`); d.setMonth(d.getMonth() + i);
      save(table, { ...base, id: i ? newId() : base.id, due: d.toISOString().slice(0, 10), description: n > 1 ? `${base.description} (${i + 1}/${n})` : base.description, ...(i ? { paidAt: undefined, paidAmount: undefined } : {}) });
    }
    onDone();
  };

  const contractOpts = [{ value: '', label: 'Nenhum' }, ...[...contracts].sort((a, b) => b.number - a.number).map((k) => ({ value: k.id, label: `nº ${k.number} · ${k.title || k.eventType} · ${dateBR(k.eventDate)}` }))];

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-6"><Field label="Descrição"><Input value={e.description} onChange={(x) => set('description', x.target.value)} autoFocus /></Field></div>
        {kind === 'pagar' ? (<>
          <div className="sm:col-span-3">
            <Field label="Fornecedor">
              <Select value={e.supplierId ?? ''} onChange={(x) => { const s = suppliers.find((y) => y.id === x.target.value); setE((p) => ({ ...p, supplierId: x.target.value || undefined, category: s?.category && PAYABLE_CATEGORIES.includes(s.category as never) ? s.category : p.category })); }}
                options={[{ value: '', label: 'Outro (digitar ao lado)' }, ...[...suppliers].sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ value: s.id, label: s.name }))]} />
            </Field>
          </div>
          <div className="sm:col-span-3">
            {e.supplierId ? <Field label="Categoria"><Select value={e.category} onChange={(x) => set('category', x.target.value)} options={PAYABLE_CATEGORIES} /></Field>
              : <Field label="Favorecido"><Input value={e.payee ?? ''} onChange={(x) => set('payee', x.target.value)} placeholder="Ex.: Companhia de energia" /></Field>}
          </div>
          {!e.supplierId && <div className="sm:col-span-3"><Field label="Categoria"><Select value={e.category} onChange={(x) => set('category', x.target.value)} options={PAYABLE_CATEGORIES} /></Field></div>}
        </>) : (
          <div className="sm:col-span-3">
            <Field label="Cliente">
              <Select value={e.clientId ?? ''} onChange={(x) => set('clientId', x.target.value || undefined)}
                options={[{ value: '', label: 'Nenhum' }, ...[...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: c.name }))]} />
            </Field>
          </div>
        )}
        <div className="sm:col-span-3">
          <Field label="Evento / contrato">
            <Select value={e.contractId ?? ''} onChange={(x) => { const k = contracts.find((y) => y.id === x.target.value); setE((p) => ({ ...p, contractId: x.target.value || undefined, ...(kind === 'receber' && k ? { clientId: k.clientId } : {}) })); }} options={contractOpts} />
          </Field>
        </div>
        <div className="sm:col-span-2"><Field label="Vencimento"><Input type="date" value={e.due} onChange={(x) => set('due', x.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Valor (R$)"><NumberInput money value={e.amount} onValue={(n) => set('amount', n)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Forma de pagamento"><Select value={e.method ?? ''} onChange={(x) => set('method', x.target.value || undefined)} options={[{ value: '', label: '—' }, ...PAY_METHODS]} /></Field></div>
        {isNew && (
          <div className="sm:col-span-2"><Field label="Repetir por (meses)" hint={<span className="text-[11px] text-muted">contas fixas</span>}><NumberInput decimals={0} value={repeat} onValue={setRepeat} /></Field></div>
        )}
        {!isNew && (<>
          <div className="sm:col-span-2"><Field label={kind === 'receber' ? 'Recebido em' : 'Pago em'}><Input type="date" value={e.paidAt ?? ''} onChange={(x) => set('paidAt', x.target.value || undefined)} /></Field></div>
          <div className="sm:col-span-2"><Field label={kind === 'receber' ? 'Valor recebido' : 'Valor pago'}><NumberInput money value={e.paidAmount ?? (e.paidAt ? e.amount : 0)} onValue={(n) => set('paidAmount', n)} /></Field></div>
        </>)}
        <div className="sm:col-span-6"><Field label="Observações"><TextArea rows={2} value={e.notes ?? ''} onChange={(x) => set('notes', x.target.value)} /></Field></div>
      </div>
      {e.clientId && kind === 'receber' && <p className="text-xs text-muted">Cliente: {clientById(e.clientId)?.name}</p>}
      {err && <p className="text-sm font-medium text-danger">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onDone}>Cancelar</button>
        <button type="submit" className="btn-primary">Salvar</button>
      </div>
    </form>
  );
}

export function PayModal({ kind, entry, onDone }: { kind: Kind; entry: Entry; onDone: () => void }) {
  const { save } = useStore();
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState(entry.amount);
  const [method, setMethod] = useState(entry.method ?? 'PIX');
  return (
    <div className="space-y-4">
      <p className="text-sm"><b>{entry.description}</b> · vencimento {dateBR(entry.due)} · {brl(entry.amount)}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={kind === 'receber' ? 'Recebido em' : 'Pago em'}><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Valor"><NumberInput money value={amount} onValue={setAmount} /></Field>
        <Field label="Forma"><Select value={method} onChange={(e) => setMethod(e.target.value)} options={PAY_METHODS} /></Field>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-outline" onClick={onDone}>Cancelar</button>
        <button className="btn-primary" onClick={() => { save(kind === 'receber' ? 'receivables' : 'payables', { ...entry, paidAt: date || todayISO(), paidAmount: amount, method }); onDone(); }}>
          <CheckCircle2 className="h-4 w-4" /> Confirmar {kind === 'receber' ? 'recebimento' : 'pagamento'}
        </button>
      </div>
    </div>
  );
}

export default function Contas({ kind }: { kind: Kind }) {
  const store = useStore();
  const { clientById, supplierById, contractById, save, remove } = store;
  const rows = (kind === 'receber' ? store.receivables : store.payables) as Entry[];
  const table = kind === 'receber' ? 'receivables' : 'payables';
  const [q, setQ] = useState('');
  const [period, setPeriod] = useState(month(todayISO()));
  const [filter, setFilter] = useState<'abertas' | 'todas' | 'pagas' | 'vencidas'>('abertas');
  const [cat, setCat] = useState('Todas');
  const [editing, setEditing] = useState<{ entry: Entry; isNew: boolean } | null>(null);
  const [paying, setPaying] = useState<Entry | null>(null);
  const [del, setDel] = useState<Entry | null>(null);
  const t = todayISO();
  const paidWord = kind === 'receber' ? 'Recebido' : 'Pago';

  const who = (r: Entry) => kind === 'receber' ? clientById(r.clientId)?.name ?? '' : supplierById(r.supplierId)?.name ?? r.payee ?? '';

  const months = useMemo(() => {
    const s = new Set(rows.map((r) => month(r.due)));
    s.add(month(t));
    return [...s].sort();
  }, [rows, t]);

  const list = useMemo(() => {
    const s = norm(q.trim());
    return rows
      .filter((r) => filter === 'vencidas' || period === 'todos' || month(r.due) === period)
      .filter((r) => filter === 'todas' || (filter === 'pagas' ? !!r.paidAt : filter === 'vencidas' ? !r.paidAt && r.due < t : !r.paidAt))
      .filter((r) => kind === 'receber' || cat === 'Todas' || r.category === cat)
      .filter((r) => !s || norm(`${r.description} ${who(r)} ${r.category ?? ''}`).includes(s))
      .sort((a, b) => a.due.localeCompare(b.due));
  }, [rows, q, period, filter, cat, t, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = rows.filter((r) => !r.paidAt);
  const overdue = open.filter((r) => r.due < t);
  const next7 = open.filter((r) => r.due >= t && r.due <= plusDaysISO(7));
  const inMonth = rows.filter((r) => month(r.due) === month(t));
  const sum = (xs: Entry[]) => xs.reduce((s, r) => s + r.amount, 0);
  const paidSum = (xs: Entry[]) => xs.filter((r) => r.paidAt).reduce((s, r) => s + (r.paidAmount ?? r.amount), 0);

  const blank = (): Entry => ({ id: newId(), description: '', due: t, amount: 0, category: kind === 'pagar' ? 'Outros' : '' } as Entry);

  return (
    <>
      <PageHeader title={kind === 'receber' ? 'Contas a Receber' : 'Contas a Pagar'}
        subtitle={kind === 'receber' ? 'Parcelas dos contratos e outros recebimentos' : 'Fornecedores, despesas fixas e custos dos eventos'}
        action={<button className="btn-primary" onClick={() => setEditing({ entry: blank(), isNew: true })}><Plus className="h-4 w-4" /> Nova conta</button>} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Vencidas" value={brl(sum(overdue))} hint={`${overdue.length} contas`} tone={overdue.length ? 'danger' : undefined} icon={<AlertTriangle className="h-6 w-6" />} />
        <Stat label="Próximos 7 dias" value={brl(sum(next7))} hint={`${next7.length} contas`} icon={<Clock className="h-6 w-6" />} />
        <Stat label={`Em aberto (total)`} value={brl(sum(open))} hint={`${open.length} contas`} tone="primary" />
        <Stat label={`${paidWord} no mês`} value={brl(paidSum(inMonth))} hint={`de ${brl(sum(inMonth))} com vencimento no mês`} tone="ok" icon={<CheckCircle2 className="h-6 w-6" />} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar descrição, nome…" />
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}
          options={[{ value: 'abertas', label: 'Em aberto' }, { value: 'vencidas', label: 'Vencidas (todas)' }, { value: 'pagas', label: kind === 'receber' ? 'Recebidas' : 'Pagas' }, { value: 'todas', label: 'Todas' }]} />
        {filter !== 'vencidas' && (
          <Select className="w-auto" value={period} onChange={(e) => setPeriod(e.target.value)}
            options={[...months.map((m) => ({ value: m, label: monthLabel(m) })), { value: 'todos', label: 'Todos os meses' }]} />
        )}
        {kind === 'pagar' && <Select className="w-auto" value={cat} onChange={(e) => setCat(e.target.value)} options={['Todas', ...PAYABLE_CATEGORIES]} />}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line"><tr>
            {['Vencimento', 'Descrição', kind === 'receber' ? 'Cliente' : 'Favorecido', 'Evento', 'Valor', 'Situação', ''].map((h) => <th key={h} className="th">{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((r) => {
              const st = dueStatus(r);
              const k = contractById(r.contractId);
              return (
                <tr key={r.id} className={r.paidAt ? 'text-muted' : ''}>
                  <td className="td whitespace-nowrap">{dateBR(r.due)}</td>
                  <td className="td"><span className="font-medium text-fg">{r.description}</span>{kind === 'pagar' && <span className="ml-2 text-xs text-muted">{r.category}</span>}</td>
                  <td className="td">{who(r)}</td>
                  <td className="td">{k ? <Link to={`/contratos/${k.id}`} className="text-primary hover:underline">nº {k.number}</Link> : ''}</td>
                  <td className="td tabular whitespace-nowrap">{brl(r.amount)}{r.paidAt && r.paidAmount !== undefined && r.paidAmount !== r.amount && <span className="block text-xs">{paidWord.toLowerCase()} {brl(r.paidAmount)}</span>}</td>
                  <td className="td"><Badge status={st === 'Pago' ? paidWord : st} />{r.paidAt && <span className="ml-1 text-xs">{dateBR(r.paidAt)}</span>}</td>
                  <td className="td">
                    <div className="flex justify-end gap-1">
                      {!r.paidAt
                        ? <button className="btn-outline h-8 px-2.5 text-xs text-ok" onClick={() => setPaying(r)}><CheckCircle2 className="h-3.5 w-3.5" /> {kind === 'receber' ? 'Receber' : 'Pagar'}</button>
                        : <button className="btn-ghost h-8 px-2 text-xs" title="Desfazer baixa" onClick={() => save(table, { ...r, paidAt: undefined, paidAmount: undefined })}><Undo2 className="h-3.5 w-3.5" /></button>}
                      <button className="btn-ghost h-8 px-2" title="Editar" onClick={() => setEditing({ entry: r, isNew: false })}><Pencil className="h-3.5 w-3.5" /></button>
                      <button className="btn-ghost h-8 px-2" title="Duplicar" onClick={() => setEditing({ entry: { ...r, id: newId(), paidAt: undefined, paidAmount: undefined }, isNew: true })}><Copy className="h-3.5 w-3.5" /></button>
                      <button className="btn-ghost h-8 px-2 text-danger" title="Apagar" onClick={() => setDel(r)}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {list.length > 0 && (
            <tfoot className="border-t border-line font-semibold">
              <tr><td className="td" colSpan={4}>{list.length} contas</td><td className="td tabular">{brl(sum(list))}</td><td className="td" colSpan={2} /></tr>
            </tfoot>
          )}
        </table>
        {!list.length && <div className="p-4"><Empty>Nenhuma conta neste filtro.</Empty></div>}
      </div>

      <Modal open={!!editing} size="wide" title={editing?.isNew ? 'Nova conta' : 'Editar conta'} onClose={() => setEditing(null)}>
        {editing && <EntryForm kind={kind} initial={editing.entry} isNew={editing.isNew} onDone={() => setEditing(null)} />}
      </Modal>
      <Modal open={!!paying} title={kind === 'receber' ? 'Registrar recebimento' : 'Registrar pagamento'} onClose={() => setPaying(null)}>
        {paying && <PayModal kind={kind} entry={paying} onDone={() => setPaying(null)} />}
      </Modal>
      <Confirm open={!!del} title="Apagar conta" message={<>Apagar <b>{del?.description}</b> ({del && brl(del.amount)})?</>}
        onCancel={() => setDel(null)} onConfirm={() => { if (del) remove(table, del.id); setDel(null); }} />
    </>
  );
}
