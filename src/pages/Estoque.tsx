import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, PackagePlus, Trash2 } from 'lucide-react';
import { newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, dateBR, plusDaysISO, todayISO } from '../lib/format';
import { DEFAULT_STOCK } from '../lib/seed';
import { STOCK_UNITS, type StockItem, type StockMove } from '../lib/types';
import { Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, Stat, TextArea } from '../components/ui';

type MoveType = StockMove['type'];
const r2 = (n: number) => Math.round(n * 100) / 100;
const qtyBR = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const LABEL: Record<MoveType, string> = { entrada: 'Entrada', saida: 'Retirada', ajuste: 'Contagem' };

/** Movimentos em ordem (data e, no mesmo dia, a ordem em que foram lançados). */
const ordered = (it: StockItem) => it.moves.map((m, i) => ({ m, i })).sort((a, b) => a.m.date.localeCompare(b.m.date) || a.i - b.i).map((x) => x.m);

/** Quantidade em estoque: entradas somam, retiradas tiram, contagem substitui. */
function stockQty(it: StockItem, until?: string) {
  let q = 0;
  for (const m of ordered(it)) {
    if (until && m.date > until) break;
    q = m.type === 'ajuste' ? m.qty : m.type === 'entrada' ? q + m.qty : q - m.qty;
  }
  return r2(q);
}

const lastOut = (it: StockItem) => ordered(it).filter((m) => m.type === 'saida').pop();

export default function Estoque() {
  const { stock, saveMany } = useStore();
  const { user } = useAuth();
  const [tab, setTab] = useState<'itens' | 'movs'>('itens');
  const [q, setQ] = useState('');
  const [move, setMove] = useState<{ item: StockItem; type: MoveType } | null>(null);
  const [edit, setEdit] = useState<StockItem | null>(null);
  const [busy, setBusy] = useState(false);

  const today = todayISO();
  const month = today.slice(0, 7);
  const items = useMemo(() => [...stock].sort((a, b) => a.name.localeCompare(b.name)), [stock]);
  const shown = items.filter((it) => !q.trim() || it.name.toLowerCase().includes(q.trim().toLowerCase()));

  const totalValue = items.reduce((s, it) => s + Math.max(0, stockQty(it)) * it.price, 0);
  const low = items.filter((it) => stockQty(it) <= it.min);
  const monthMoves = items.flatMap((it) => it.moves.filter((m) => m.date.startsWith(month)).map((m) => ({ it, m })));
  const usedMonth = monthMoves.filter((x) => x.m.type === 'saida').reduce((s, x) => s + x.m.qty * (x.m.price ?? x.it.price), 0);
  const boughtMonth = monthMoves.filter((x) => x.m.type === 'entrada').reduce((s, x) => s + x.m.qty * (x.m.price ?? 0), 0);

  const createDefaults = async () => {
    setBusy(true);
    try {
      const have = new Set(stock.map((s) => s.name.toLowerCase()));
      await saveMany('stock', DEFAULT_STOCK.filter((d) => !have.has(d.name.toLowerCase()))
        .map((d) => ({ id: newId(), name: d.name, unit: d.unit, price: 0, min: 0, moves: [], createdAt: today })));
    } finally { setBusy(false); }
  };

  const blank = (): StockItem => ({ id: newId(), name: '', unit: 'unidade', price: 0, min: 0, moves: [], createdAt: today });

  return (
    <>
      <PageHeader title="Estoque" subtitle="Material de limpeza e descartáveis: o que tem, quanto vale e quem pegou"
        action={<button className="btn-primary" onClick={() => setEdit(blank())}><PackagePlus className="h-4 w-4" /> Novo item</button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Valor em estoque" value={brl(totalValue)} hint={`${items.length} itens`} />
        <Stat label="Acabando" value={low.length} tone={low.length ? 'danger' : undefined} hint={low.length ? low.map((i) => i.name.split(' (')[0]).slice(0, 3).join(', ') + (low.length > 3 ? '…' : '') : 'Tudo acima do mínimo'} />
        <Stat label="Usado no mês" value={brl(usedMonth)} hint="Retiradas × valor unitário" />
        <Stat label="Comprado no mês" value={brl(boughtMonth)} tone="ok" hint="Entradas lançadas" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-line p-0.5">
          <button className={clsx('btn-ghost h-8 px-3 text-xs', tab === 'itens' && 'bg-soft')} onClick={() => setTab('itens')}>Itens</button>
          <button className={clsx('btn-ghost h-8 px-3 text-xs', tab === 'movs' && 'bg-soft')} onClick={() => setTab('movs')}>Movimentações</button>
        </div>
        {tab === 'itens' && <Search value={q} onChange={setQ} placeholder="Buscar item…" />}
      </div>

      {tab === 'itens' && !items.length && (
        <Empty>
          <p>Nenhum item no estoque ainda.</p>
          <button className="btn-primary mt-3" disabled={busy} onClick={createDefaults}>Cadastrar os itens básicos</button>
          <p className="mt-2 text-xs">Papel toalha, papel higiênico, sabonete líquido, multiuso, detergente, saco de lixo e álcool 70%. Depois é só lançar a quantidade e o valor de cada um.</p>
        </Empty>
      )}

      {tab === 'itens' && shown.length > 0 && (
        <div className="card divide-y divide-line">
          {shown.map((it) => {
            const qty = stockQty(it);
            const out = lastOut(it);
            const isLow = qty <= it.min;
            return (
              <div key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <button className="min-w-0 flex-1 text-left" onClick={() => setEdit(it)}>
                  <p className="font-semibold">{it.name}</p>
                  <p className="text-xs text-muted">
                    {it.price ? `${brl(it.price)} / ${it.unit}` : <span className="text-warn">sem valor: clique para preencher</span>}
                    {out ? ` · última retirada ${dateBR(out.date)}${out.by ? ` (${out.by})` : ''}` : ''}
                  </p>
                </button>
                <div className="w-28 text-right">
                  <p className={clsx('text-lg font-bold tabular', isLow && 'text-danger')}>{qtyBR(qty)} <span className="text-xs font-normal text-muted">{it.unit}{Math.abs(qty) === 1 ? '' : 's'}</span></p>
                  <p className="text-xs text-muted">{isLow ? <span className="font-semibold text-danger">{qty <= 0 ? 'Acabou' : 'Acabando'}</span> : it.price ? brl(qty * it.price) : ''}</p>
                </div>
                <div className="flex gap-1">
                  <button className="btn-outline h-9 px-3" onClick={() => setMove({ item: it, type: 'saida' })} title="Registrar uso"><ArrowUpFromLine className="h-4 w-4" /> Retirar</button>
                  <button className="btn-outline h-9 px-3" onClick={() => setMove({ item: it, type: 'entrada' })} title="Registrar compra"><ArrowDownToLine className="h-4 w-4" /> Entrada</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'movs' && <Moves items={items} />}

      {move && <MoveModal key={`${move.item.id}${move.type}`} item={stock.find((s) => s.id === move.item.id) ?? move.item} type={move.type} by={user?.name} onClose={() => setMove(null)} />}
      {edit && <ItemModal key={edit.id} item={stock.find((s) => s.id === edit.id) ?? edit} onClose={() => setEdit(null)} onMove={(type) => { const it = stock.find((s) => s.id === edit.id); if (it) { setEdit(null); setMove({ item: it, type }); } }} />}
    </>
  );
}

/** Lançar entrada, retirada ou contagem. */
function MoveModal({ item, type, by, onClose }: { item: StockItem; type: MoveType; by?: string; onClose: () => void }) {
  const { save, contracts } = useStore();
  const [m, setM] = useState<StockMove>({ id: newId(), type, date: todayISO(), qty: type === 'ajuste' ? stockQty(item) : 0, price: item.price || undefined, by });
  const [err, setErr] = useState('');
  const set = <K extends keyof StockMove>(k: K, v: StockMove[K]) => { setM((p) => ({ ...p, [k]: v })); setErr(''); };
  const now = stockQty(item, m.date);
  // Eventos perto da data (para ligar a retirada ao evento).
  const events = contracts.filter((c) => c.status !== 'Cancelado' && c.eventDate && Math.abs(Date.parse(c.eventDate) - Date.parse(m.date)) <= 7 * 86400000)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const submit = () => {
    if (!(m.qty > 0) && type !== 'ajuste') return setErr('Informe a quantidade.');
    if (type === 'ajuste' && m.qty < 0) return setErr('A contagem não pode ser negativa.');
    if (!m.date) return setErr('Informe a data.');
    if (type === 'saida' && m.qty > now) return setErr(`Só tem ${qtyBR(now)} ${item.unit}(s) em estoque nessa data. Se a contagem está errada, lance uma Contagem antes.`);
    const move: StockMove = { ...m, by: m.by?.trim() || undefined, note: m.note?.trim() || undefined, price: type === 'saida' ? item.price || undefined : m.price || undefined };
    // A compra atualiza o valor unitário do item.
    const price = type === 'entrada' && m.price ? m.price : item.price;
    save('stock', { ...item, price, moves: [...item.moves, move] });
    onClose();
  };

  return (
    <Modal open title={`${LABEL[type]} · ${item.name}`} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">Em estoque hoje: <b className="text-fg">{qtyBR(stockQty(item))} {item.unit}(s)</b>{m.date !== todayISO() ? ` · em ${dateBR(m.date)}: ${qtyBR(now)}` : ''}</p>
      {err && <p className="mb-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={type === 'ajuste' ? `Quantidade contada (${item.unit})` : `Quantidade (${item.unit})`}><NumberInput decimals={2} value={m.qty} onValue={(n) => set('qty', n)} autoFocus /></Field>
        <Field label={type === 'saida' ? 'Data que pegou' : type === 'entrada' ? 'Data da compra' : 'Data da contagem'}><Input type="date" value={m.date} onChange={(e) => set('date', e.target.value)} /></Field>
        {type === 'entrada' && <Field label={`Valor por ${item.unit}`} hint={m.price && m.qty ? `Total ${brl(m.price * m.qty)}` : undefined}><NumberInput money value={m.price ?? 0} onValue={(n) => set('price', n || undefined)} /></Field>}
        <Field label={type === 'saida' ? 'Quem pegou' : 'Quem lançou'}><Input value={m.by ?? ''} onChange={(e) => set('by', e.target.value)} /></Field>
        {type === 'saida' && (
          <Field label="Para qual evento (opcional)">
            <Select value={m.contractId ?? ''} onChange={(e) => set('contractId', e.target.value || undefined)}
              options={[{ value: '', label: events.length ? 'Nenhum / uso geral' : 'Nenhum evento perto dessa data' }, ...events.map((c) => ({ value: c.id, label: `${dateBR(c.eventDate)} · ${c.title}` }))]} />
          </Field>
        )}
        <div className="sm:col-span-2"><Field label="Observação"><TextArea rows={2} value={m.note ?? ''} onChange={(e) => set('note', e.target.value)} placeholder={type === 'entrada' ? 'Onde comprou, nota fiscal…' : type === 'saida' ? 'Ex.: banheiros, cozinha, limpeza pós-evento…' : ''} /></Field></div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-outline" onClick={onClose}>Cancelar</button>
        <button className="btn-primary" onClick={submit}>Lançar {LABEL[type].toLowerCase()}</button>
      </div>
    </Modal>
  );
}

/** Cadastro do item + histórico dele. */
function ItemModal({ item, onClose, onMove }: { item: StockItem; onClose: () => void; onMove: (t: MoveType) => void }) {
  const { stock, save, remove, role, contractById } = useStore();
  const exists = stock.some((s) => s.id === item.id);
  const [it, setIt] = useState<StockItem>(item);
  const [initial, setInitial] = useState(0);
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const set = <K extends keyof StockItem>(k: K, v: StockItem[K]) => { setIt((p) => ({ ...p, [k]: v })); setErr(''); };
  const canDelete = role === 'Diretoria';

  const submit = () => {
    if (!it.name.trim()) return setErr('Preencha o nome do item.');
    if (stock.some((s) => s.id !== it.id && s.name.trim().toLowerCase() === it.name.trim().toLowerCase())) return setErr('Já existe um item com esse nome.');
    const moves = !exists && initial > 0 ? [{ id: newId(), type: 'ajuste' as const, date: todayISO(), qty: initial, price: it.price || undefined, note: 'Quantidade inicial' }] : it.moves;
    save('stock', { ...it, name: it.name.trim(), moves });
    onClose();
  };
  const removeMove = (id: string) => { const next = { ...it, moves: it.moves.filter((m) => m.id !== id) }; setIt(next); save('stock', { ...item, moves: next.moves }); };

  const hist = [...ordered(it)].reverse();
  return (
    <Modal open title={exists ? it.name : 'Novo item'} onClose={onClose} size="wide">
      {err && <p className="mb-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-3"><Field label="Item"><Input value={it.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Papel higiênico" autoFocus={!exists} /></Field></div>
        <div className="sm:col-span-1"><Field label="Unidade"><Select value={it.unit} onChange={(e) => set('unit', e.target.value)} options={[...STOCK_UNITS, ...((STOCK_UNITS as readonly string[]).includes(it.unit) ? [] : [it.unit])]} /></Field></div>
        <div className="sm:col-span-1"><Field label={`Valor por ${it.unit}`}><NumberInput money value={it.price} onValue={(n) => set('price', n)} /></Field></div>
        <div className="sm:col-span-1"><Field label="Avisar com" hint={<span className="text-[11px]">mínimo</span>}><NumberInput decimals={2} value={it.min} onValue={(n) => set('min', n)} /></Field></div>
        {!exists && <div className="sm:col-span-2"><Field label={`Quantidade que tem hoje (${it.unit})`}><NumberInput decimals={2} value={initial} onValue={setInitial} /></Field></div>}
      </div>

      {exists && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm">Em estoque: <b>{qtyBR(stockQty(it))} {it.unit}(s)</b>{it.price ? ` · ${brl(Math.max(0, stockQty(it)) * it.price)}` : ''}</p>
            <button className="btn-outline h-9" onClick={() => onMove('saida')}><ArrowUpFromLine className="h-4 w-4" /> Retirar</button>
            <button className="btn-outline h-9" onClick={() => onMove('entrada')}><ArrowDownToLine className="h-4 w-4" /> Entrada</button>
            <button className="btn-outline h-9" onClick={() => onMove('ajuste')} title="Conferiu o estoque e o número é outro"><ClipboardCheck className="h-4 w-4" /> Contagem</button>
          </div>
          <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card"><tr><th className="th">Data</th><th className="th">Tipo</th><th className="th text-right">Qtd.</th><th className="th text-right">Valor</th><th className="th">Quem / evento</th>{canDelete && <th className="th" />}</tr></thead>
              <tbody className="divide-y divide-line">
                {hist.map((m) => (
                  <tr key={m.id}>
                    <td className="td whitespace-nowrap">{dateBR(m.date)}</td>
                    <td className={clsx('td', m.type === 'saida' ? 'text-danger' : m.type === 'entrada' ? 'text-ok' : '')}>{LABEL[m.type]}</td>
                    <td className="td tabular text-right">{m.type === 'saida' ? '−' : m.type === 'entrada' ? '+' : '='}{qtyBR(m.qty)}</td>
                    <td className="td tabular text-right">{m.price && m.type !== 'ajuste' ? brl(m.qty * m.price) : ''}</td>
                    <td className="td">{m.by}{m.contractId ? <span className="block text-xs text-muted">{contractById(m.contractId)?.title ?? 'Evento'}</span> : null}{m.note ? <span className="block text-xs text-muted">{m.note}</span> : null}</td>
                    {canDelete && <td className="td"><button className="btn-ghost h-7 px-1.5 text-danger" onClick={() => removeMove(m.id)} aria-label="Apagar lançamento"><Trash2 className="h-3.5 w-3.5" /></button></td>}
                  </tr>
                ))}
                {!hist.length && <tr><td className="td text-muted" colSpan={6}>Nenhuma movimentação ainda. Use "Contagem" para lançar o que tem hoje.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {exists && canDelete && <button className="btn-ghost text-danger" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /> Apagar item</button>}
        <div className="ml-auto flex gap-2">
          <button className="btn-outline" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={submit}>Salvar</button>
        </div>
      </div>
      <Confirm open={del} title="Apagar item" message={<>Apagar <b>{it.name}</b> e todo o histórico dele?</>} onCancel={() => setDel(false)} onConfirm={() => { remove('stock', it.id); onClose(); }} />
    </Modal>
  );
}

/** Todas as movimentações, com filtro por mês, item e tipo. */
function Moves({ items }: { items: StockItem[] }) {
  const { contractById } = useStore();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [itemId, setItemId] = useState('');
  const [type, setType] = useState('');
  const rows = items.filter((it) => !itemId || it.id === itemId)
    .flatMap((it) => it.moves.map((m) => ({ it, m })))
    .filter(({ m }) => (!month || m.date.startsWith(month)) && (!type || m.type === type))
    .sort((a, b) => b.m.date.localeCompare(a.m.date));
  const total = (t: MoveType) => rows.filter((x) => x.m.type === t).reduce((s, x) => s + x.m.qty * (x.m.price ?? x.it.price), 0);
  const months = [...new Set([todayISO().slice(0, 7), plusDaysISO(-31).slice(0, 7), ...items.flatMap((it) => it.moves.map((m) => m.date.slice(0, 7)))])].sort().reverse();

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <Select className="w-auto" value={month} onChange={(e) => setMonth(e.target.value)} options={[{ value: '', label: 'Todos os meses' }, ...months.map((m) => ({ value: m, label: new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) }))]} />
        <Select className="w-auto" value={itemId} onChange={(e) => setItemId(e.target.value)} options={[{ value: '', label: 'Todos os itens' }, ...items.map((it) => ({ value: it.id, label: it.name }))]} />
        <Select className="w-auto" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'Entradas e retiradas' }, { value: 'saida', label: 'Só retiradas' }, { value: 'entrada', label: 'Só entradas' }, { value: 'ajuste', label: 'Só contagens' }]} />
        <p className="ml-auto self-center text-sm">Retiradas: <b className="text-danger">{brl(total('saida'))}</b> · Entradas: <b className="text-ok">{brl(total('entrada'))}</b></p>
      </div>
      {!rows.length ? <Empty>Nenhuma movimentação nesse período.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th">Data</th><th className="th">Item</th><th className="th">Tipo</th><th className="th text-right">Qtd.</th><th className="th text-right">Valor</th><th className="th">Quem pegou / lançou</th><th className="th">Evento / obs.</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ it, m }) => (
                <tr key={m.id}>
                  <td className="td whitespace-nowrap">{dateBR(m.date)}</td>
                  <td className="td">{it.name}</td>
                  <td className={clsx('td', m.type === 'saida' ? 'text-danger' : m.type === 'entrada' ? 'text-ok' : '')}>{LABEL[m.type]}</td>
                  <td className="td tabular whitespace-nowrap text-right">{qtyBR(m.qty)} {it.unit}</td>
                  <td className="td tabular text-right">{m.type !== 'ajuste' && (m.price ?? it.price) ? brl(m.qty * (m.price ?? it.price)) : ''}</td>
                  <td className="td">{m.by}</td>
                  <td className="td text-xs text-muted">{[m.contractId && (contractById(m.contractId)?.title ?? 'Evento'), m.note].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
