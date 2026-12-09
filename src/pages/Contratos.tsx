import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, FileDown, ListChecks, Loader2, MessageCircle, Plus, RefreshCw, Trash2, UserPlus, X } from 'lucide-react';
import { contractTotal, dueStatus, newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, dateBR, todayISO } from '../lib/format';
import { buildContractPdf, canShareFile, downloadFile, sendContractWhatsapp, type ContractFile } from '../lib/contractPdf';
import { hoursBetween, isTemplate } from '../lib/contractTemplate';
import { CONTRACT_STATUS, EVENT_TYPES, PAY_METHODS, type Contract, type ContractStatus, type Installment, type Receivable } from '../lib/types';
import { Badge, Card, Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, TextArea } from '../components/ui';
import ClientForm, { emptyClient } from '../components/ClientForm';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Contratos() {
  const { contracts, clientById } = useStore();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'Todos' | ContractStatus>('Todos');
  const [when, setWhen] = useState<'proximos' | 'todos' | 'passados'>('proximos');
  const navigate = useNavigate();
  const t = todayISO();

  const list = useMemo(() => {
    const s = norm(q.trim());
    return contracts
      .filter((k) => status === 'Todos' || k.status === status)
      .filter((k) => when === 'todos' || (when === 'proximos' ? k.eventDate >= t : k.eventDate < t))
      .filter((k) => !s || norm(`${k.number} ${k.title} ${k.eventType} ${clientById(k.clientId)?.name ?? ''}`).includes(s))
      .sort((a, b) => (when === 'passados' ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate)));
  }, [contracts, q, status, when, t, clientById]);
  const sum = list.filter((k) => k.status !== 'Cancelado').reduce((s, k) => s + contractTotal(k), 0);

  return (
    <>
      <PageHeader title="Contratos" subtitle={`${list.length} contratos · ${brl(sum)} (sem os cancelados)`}
        action={<button className="btn-primary" onClick={() => navigate('/contratos/novo')}><Plus className="h-4 w-4" /> Novo contrato</button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar nº, evento, cliente…" />
        <Select className="w-auto" value={when} onChange={(e) => setWhen(e.target.value as typeof when)}
          options={[{ value: 'proximos', label: 'Eventos de hoje em diante' }, { value: 'passados', label: 'Eventos passados' }, { value: 'todos', label: 'Todas as datas' }]} />
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} options={['Todos', ...CONTRACT_STATUS]} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-line"><tr>{['Nº', 'Data do evento', 'Evento', 'Cliente', 'Convidados', 'Valor', 'Situação'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((k) => (
              <tr key={k.id} className="cursor-pointer hover:bg-soft/60" onClick={() => navigate(`/contratos/${k.id}`)}>
                <td className="td font-mono text-xs">{k.number}</td>
                <td className="td whitespace-nowrap">{dateBR(k.eventDate)} <span className="text-xs text-muted">{k.startTime}</span></td>
                <td className="td"><span className="font-semibold">{k.title || k.eventType}</span> <span className="text-xs text-muted">{k.eventType}</span></td>
                <td className="td">{clientById(k.clientId)?.name}</td>
                <td className="td tabular">{k.guests || ''}</td>
                <td className="td tabular">{brl(contractTotal(k))}</td>
                <td className="td"><Badge status={k.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="p-4"><Empty>Nenhum contrato encontrado.</Empty></div>}
      </div>
    </>
  );
}

/** Divide o total em parcelas: sinal (opcional) + parcelas mensais iguais. */
function splitInstallments(total: number, n: number, first: string, signal: number): Installment[] {
  const out: Installment[] = [];
  let rest = total;
  const start = new Date(`${first}T12:00:00`);
  if (signal > 0) { out.push({ id: newId(), description: 'Sinal', due: first, amount: Math.min(signal, total), method: 'PIX' }); rest -= Math.min(signal, total); }
  const count = Math.max(0, n - out.length);
  const each = count ? Math.floor((rest / count) * 100) / 100 : 0;
  for (let i = 0; i < count; i++) {
    const d = new Date(start); d.setMonth(d.getMonth() + i + (signal > 0 ? 1 : 0));
    const amount = i === count - 1 ? Math.round((rest - each * (count - 1)) * 100) / 100 : each;
    out.push({ id: newId(), description: `Parcela ${out.length + 1}`, due: d.toISOString().slice(0, 10), amount, method: 'PIX' });
  }
  return out;
}

/** Cria/atualiza as contas a receber do contrato (uma por parcela). Parcelas já recebidas não mudam. */
export function receivablesFor(k: Contract, current: Receivable[]) {
  const mine = current.filter((r) => r.contractId === k.id);
  const keep = new Set<string>();
  const upserts: Receivable[] = [];
  for (const p of k.installments) {
    const id = `${k.id}:${p.id}`;
    keep.add(id);
    const old = mine.find((r) => r.id === id);
    if (old?.paidAt) continue;
    const next: Receivable = { ...old, id, contractId: k.id, clientId: k.clientId, description: `Contrato nº ${k.number} · ${p.description || 'Parcela'}`, due: p.due, amount: p.amount, method: p.method ?? old?.method };
    if (!old || old.due !== next.due || old.amount !== next.amount || old.description !== next.description || old.clientId !== next.clientId || old.method !== next.method) upserts.push(next);
  }
  const removes = mine.filter((r) => !r.paidAt && !keep.has(r.id) && r.id.startsWith(`${k.id}:`)).map((r) => r.id);
  return { upserts, removes };
}

const SIGNED: ContractStatus[] = ['Assinado', 'Realizado'];

/** Remonta o formulário ao trocar de contrato (ou ir de um contrato para "novo"). */
export function ContratoForm() {
  const { id } = useParams();
  return <ContratoEditor key={id} />;
}

function ContratoEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const store = useStore();
  const { contractById, clients, clientById, company, save, remove, receivables, canFinance, role, nextContractNumber, leads } = store;
  const { user } = useAuth();
  const navigate = useNavigate();
  const existing = id && id !== 'novo' ? contractById(id) : undefined;

  const [k, setK] = useState<Contract>(() => existing ?? {
    id: newId(), number: 0, clientId: params.get('cliente') ?? '', eventType: 'Casamento', title: params.get('titulo') ?? '', eventDate: params.get('data') ?? '',
    startTime: params.get('inicio') || '19:00', endTime: params.get('fim') || '02:00', guests: 0, durationHours: 6, googleUid: params.get('google') || undefined, items: [{ id: newId(), description: 'Locação do espaço', qty: 1, price: 0, details: '' }],
    discount: 0, installments: [], status: 'Orçamento', clauses: company.contractTemplate, contractDate: todayISO(), notes: params.get('obs') ?? '', seller: user?.name, createdAt: todayISO(),
  });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [newClient, setNewClient] = useState(false);
  const [showText, setShowText] = useState(false);
  const [send, setSend] = useState<Contract | null>(null);
  const [del, setDel] = useState(false);
  const [plan, setPlan] = useState({ n: 3, first: todayISO(), signal: 0 });
  const set = <K extends keyof Contract>(key: K, v: Contract[K]) => { setK((p) => ({ ...p, [key]: v })); setMsg(''); };

  if (id && id !== 'novo' && !existing) return <Empty>Contrato não encontrado. <Link to="/contratos" className="font-semibold text-primary">Voltar</Link></Empty>;

  const total = contractTotal(k);
  const planned = Math.round(k.installments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const diff = Math.round((total - planned) * 100) / 100;
  const client = clientById(k.clientId);
  const linked = receivables.filter((r) => r.contractId === k.id);
  const sameDay = store.contracts.filter((x) => x.id !== k.id && x.eventDate === k.eventDate && k.eventDate && x.status !== 'Cancelado');

  const persist = (): Contract | null => {
    setErr('');
    if (!k.clientId) { setErr('Escolha o cliente.'); return null; }
    if (!k.eventDate) { setErr('Preencha a data do evento.'); return null; }
    const next: Contract = {
      ...k,
      number: k.number || nextContractNumber(),
      items: k.items.filter((i) => i.description.trim() || i.price),
      signedAt: SIGNED.includes(k.status) ? k.signedAt ?? todayISO() : k.signedAt,
    };
    save('contracts', next);
    setK(next);
    // Veio do Funil de vendas: liga o interessado ao contrato e, quando assina, marca como Fechado.
    const lead = leads.find((l) => l.id === params.get('lead') || l.contractId === next.id);
    if (lead && (lead.contractId !== next.id || (SIGNED.includes(next.status) && lead.stage !== 'Fechado'))) {
      const won = SIGNED.includes(next.status) && lead.stage !== 'Fechado';
      save('leads', { ...lead, contractId: next.id, clientId: next.clientId, ...(won ? {
        stage: 'Fechado' as const, stageAt: todayISO(), lostReason: undefined,
        history: [{ id: newId(), at: `${todayISO()}T${new Date().toTimeString().slice(0, 5)}`, by: user?.name, text: `Etapa: ${lead.stage} → Fechado (contrato nº ${next.number} assinado)` }, ...(lead.history ?? [])],
      } : {}) });
    }
    // Contrato assinado: o financeiro já ganha as contas a receber de cada parcela.
    if (canFinance && SIGNED.includes(next.status)) syncReceivables(next, true);
    if (!existing) navigate(`/contratos/${next.id}`, { replace: true });
    return next;
  };

  const syncReceivables = (c: Contract, quiet = false) => {
    const { upserts, removes } = receivablesFor(c, receivables);
    upserts.forEach((r) => save('receivables', r));
    removes.forEach((rid) => remove('receivables', rid));
    if (!quiet || upserts.length || removes.length) setMsg(upserts.length || removes.length ? `Contas a receber atualizadas (${upserts.length + removes.length}).` : 'Contas a receber já estavam em dia.');
  };

  const setItem = (i: number, patch: Partial<Contract['items'][number]>) => set('items', k.items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setInst = (i: number, patch: Partial<Installment>) => set('installments', k.installments.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <>
      <Link to="/contratos" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Contratos</Link>
      <PageHeader title={existing ? `Contrato nº ${k.number}` : 'Novo contrato'} subtitle={client?.name}
        action={<div className="flex flex-wrap gap-2">
          {existing && <Link className="btn-outline" to={`/checklist?evento=${k.id}`}><ListChecks className="h-4 w-4" /> Checklist</Link>}
          {existing && <button className="btn-outline" onClick={async () => { const c = persist(); if (c) downloadFile(await buildContractPdf(c, clientById(c.clientId), company)); }}><FileDown className="h-4 w-4" /> Gerar PDF</button>}
          {existing && <button className="btn-outline" onClick={() => { const c = persist(); if (c) setSend(c); }}><MessageCircle className="h-4 w-4" /> Enviar por WhatsApp</button>}
          <button className="btn-primary" onClick={() => { if (persist()) setMsg('Contrato salvo.'); }}>Salvar contrato</button>
        </div>} />
      {err && <p className="mb-4 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {msg && <p className="mb-4 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{msg}</p>}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Cliente e evento">
            <div className="grid gap-3 sm:grid-cols-6">
              <div className="sm:col-span-4">
                <Field label="Cliente" hint={<button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary" onClick={() => setNewClient(true)}><UserPlus className="h-3 w-3" /> Novo cliente</button>}>
                  <Select value={k.clientId} onChange={(e) => set('clientId', e.target.value)}
                    options={[{ value: '', label: 'Escolha…' }, ...[...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: c.name }))]} />
                </Field>
              </div>
              <div className="sm:col-span-2"><Field label="Situação"><Select value={k.status} onChange={(e) => set('status', e.target.value as ContractStatus)} options={CONTRACT_STATUS} /></Field></div>
              <div className="sm:col-span-2"><Field label="Tipo de evento"><Select value={k.eventType} onChange={(e) => set('eventType', e.target.value)} options={EVENT_TYPES} /></Field></div>
              <div className="sm:col-span-4"><Field label="Nome do evento"><Input value={k.title} placeholder="Ex.: Casamento Ana & Pedro" onChange={(e) => set('title', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Data do evento"><Input type="date" value={k.eventDate} onChange={(e) => set('eventDate', e.target.value)} /></Field></div>
              <div className="sm:col-span-1"><Field label="Início"><Input type="time" value={k.startTime} onChange={(e) => set('startTime', e.target.value)} /></Field></div>
              <div className="sm:col-span-1"><Field label="Término"><Input type="time" value={k.endTime} onChange={(e) => set('endTime', e.target.value)} /></Field></div>
              <div className="sm:col-span-1"><Field label="Convidados"><NumberInput decimals={0} value={k.guests} onValue={(n) => set('guests', n)} /></Field></div>
              <div className="sm:col-span-1"><Field label="Duração (h)"><NumberInput decimals={0} value={k.durationHours ?? hoursBetween(k.startTime, k.endTime)} onValue={(n) => set('durationHours', n)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Vendedor(a)"><Input value={k.seller ?? ''} onChange={(e) => set('seller', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Data do contrato"><Input type="date" value={k.contractDate ?? ''} onChange={(e) => set('contractDate', e.target.value)} /></Field></div>
            </div>
            {sameDay.length > 0 && (
              <p className="mt-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">
                Atenção: já existe {sameDay.length === 1 ? 'outro evento' : `${sameDay.length} eventos`} nesta data: {sameDay.map((x) => `nº ${x.number} (${x.status})`).join(', ')}.
              </p>
            )}
          </Card>

          <Card title="Serviços e valores">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr><th className="th">Descrição</th><th className="th w-20">Qtd</th><th className="th w-36">Valor unit.</th><th className="th w-32 text-right">Total</th><th className="w-8" /></tr></thead>
                <tbody>
                  {k.items.map((it, i) => (
                    <tr key={it.id}>
                      <td className="py-1 pr-2">
                        <Input value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
                        <TextArea rows={2} className="mt-1 text-xs" placeholder="O que está incluso (sai no contrato)" value={it.details ?? ''} onChange={(e) => setItem(i, { details: e.target.value })} />
                      </td>
                      <td className="py-1 pr-2 align-top"><NumberInput decimals={2} value={it.qty} onValue={(n) => setItem(i, { qty: n })} /></td>
                      <td className="py-1 pr-2 align-top"><NumberInput money value={it.price} onValue={(n) => setItem(i, { price: n })} /></td>
                      <td className="tabular py-1 pt-3 text-right align-top">{brl(it.qty * it.price)}</td>
                      <td className="py-1 text-right align-top"><button className="btn-ghost h-8 px-2 text-muted" onClick={() => set('items', k.items.filter((_, j) => j !== i))} aria-label="Remover item"><X className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn-ghost mt-2 h-8 px-2 text-xs text-primary" onClick={() => set('items', [...k.items, { id: newId(), description: '', qty: 1, price: 0, details: '' }])}><Plus className="h-3.5 w-3.5" /> Adicionar serviço</button>
            <div className="mt-3 flex flex-wrap items-end justify-end gap-4 border-t border-line pt-3">
              <div className="w-40"><Field label="Desconto (R$)"><NumberInput money value={k.discount} onValue={(n) => set('discount', n)} /></Field></div>
              <div className="text-right"><p className="text-xs text-muted">Valor total</p><p className="tabular font-display text-2xl font-bold text-primary">{brl(total)}</p></div>
            </div>
          </Card>

          <Card title="Parcelas">
            <div className="mb-3 flex flex-wrap items-end gap-2 rounded-lg bg-soft p-3">
              <div className="w-24"><Field label="Nº parcelas"><NumberInput decimals={0} value={plan.n} onValue={(n) => setPlan({ ...plan, n })} /></Field></div>
              <div className="w-36"><Field label="Sinal (R$)"><NumberInput money value={plan.signal} onValue={(n) => setPlan({ ...plan, signal: n })} /></Field></div>
              <div className="w-40"><Field label="1º vencimento"><Input type="date" value={plan.first} onChange={(e) => setPlan({ ...plan, first: e.target.value })} /></Field></div>
              <button className="btn-outline" onClick={() => set('installments', splitInstallments(total, Math.max(1, plan.n), plan.first || todayISO(), plan.signal))}>Gerar parcelas</button>
            </div>
            {k.installments.length ? (
              <table className="w-full text-sm">
                <tbody>
                  {k.installments.map((p, i) => (
                    <tr key={p.id}>
                      <td className="py-1 pr-2"><Input value={p.description} onChange={(e) => setInst(i, { description: e.target.value })} /></td>
                      <td className="w-44 py-1 pr-2"><Input type="date" value={p.due} onChange={(e) => setInst(i, { due: e.target.value })} /></td>
                      <td className="w-40 py-1 pr-2"><NumberInput money value={p.amount} onValue={(n) => setInst(i, { amount: n })} /></td>
                      <td className="w-40 py-1 pr-2"><Select value={p.method ?? 'PIX'} onChange={(e) => setInst(i, { method: e.target.value })} options={PAY_METHODS} /></td>
                      <td className="w-8 py-1 text-right"><button className="btn-ghost h-8 px-2 text-muted" onClick={() => set('installments', k.installments.filter((_, j) => j !== i))} aria-label="Remover parcela"><X className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty>Sem parcelas. Use "Gerar parcelas" ou adicione uma a uma.</Empty>}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button className="btn-ghost h-8 px-2 text-xs text-primary" onClick={() => set('installments', [...k.installments, { id: newId(), description: `Parcela ${k.installments.length + 1}`, due: todayISO(), amount: Math.max(0, diff), method: 'PIX' }])}><Plus className="h-3.5 w-3.5" /> Adicionar parcela</button>
              <p className={`text-sm ${diff ? 'font-semibold text-warn' : 'text-muted'}`}>Soma das parcelas: {brl(planned)}{diff ? ` · faltam ${brl(diff)} para o total` : ' · confere com o total'}</p>
            </div>
          </Card>

          <Card title="Texto do contrato" action={<div className="flex gap-1">
            <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setShowText((v) => !v)}>{showText ? 'Esconder' : 'Ver / personalizar'}</button>
            <button className="btn-ghost h-8 px-2 text-xs" onClick={() => set('clauses', company.contractTemplate)}>Usar modelo padrão</button>
          </div>}>
            <p className="text-sm text-muted">
              {k.clauses === company.contractTemplate ? 'Este contrato usa o modelo padrão (editado em Configurações).' : isTemplate(k.clauses) ? 'Este contrato tem um texto personalizado só para ele.' : 'Contrato antigo, sem o modelo: o PDF sai com o modelo padrão atual.'}
              {' '}Os dados entre {'{{ }}'} são preenchidos sozinhos com o cliente, o evento e as parcelas.
            </p>
            {showText && <TextArea rows={22} value={k.clauses} onChange={(e) => set('clauses', e.target.value)} className="mt-2 font-mono text-xs leading-relaxed" />}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Observações">
            <TextArea rows={6} value={k.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Cardápio, decoração, fornecedores do cliente, combinados…" />
          </Card>
          {canFinance && existing && (
            <Card title="Contas a receber" action={<button className="btn-ghost h-8 px-2 text-xs text-primary" onClick={() => { const c = persist(); if (c) syncReceivables(c); }}><RefreshCw className="h-3.5 w-3.5" /> Atualizar</button>}>
              {linked.length ? (
                <ul className="divide-y divide-line text-sm">
                  {linked.sort((a, b) => a.due.localeCompare(b.due)).map((r) => (
                    <li key={r.id} className="flex items-center gap-2 py-2">
                      <span className="flex-1">{dateBR(r.due)}</span>
                      <span className="tabular">{brl(r.amount)}</span>
                      <Badge status={dueStatus(r) === 'Pago' ? 'Recebido' : dueStatus(r)} />
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Ainda não há contas a receber. Elas são criadas quando o contrato fica <b>Assinado</b>, ou pelo botão Atualizar.</p>}
            </Card>
          )}
          {!canFinance && <p className="text-xs text-muted">Quando o contrato for assinado, o financeiro gera as contas a receber das parcelas.</p>}
          {existing && role === 'Diretoria' && (
            <button className="btn-ghost h-9 px-2 text-xs text-danger" onClick={() => setDel(true)}><Trash2 className="h-3.5 w-3.5" /> Apagar contrato</button>
          )}
        </div>
      </div>

      <Modal open={newClient} size="wide" title="Novo cliente" onClose={() => setNewClient(false)}>
        {newClient && <ClientForm initial={emptyClient()} onDone={(c) => { setNewClient(false); if (c) set('clientId', c.id); }} />}
      </Modal>
      <Modal open={!!send} title="Enviar contrato por WhatsApp" onClose={() => setSend(null)}>
        {send && <SendWhatsapp k={send} onDone={(m) => { setSend(null); if (m) setMsg(m); }} />}
      </Modal>
      <Confirm open={del} title="Apagar contrato" onCancel={() => setDel(false)}
        message={<>Apagar o contrato nº {k.number}? As contas a receber em aberto dele também serão apagadas. As já recebidas ficam.</>}
        onConfirm={() => {
          linked.filter((r) => !r.paidAt).forEach((r) => remove('receivables', r.id));
          remove('contracts', k.id); navigate('/contratos');
        }} />
    </>
  );
}

/** Prepara o PDF ao abrir (o envio precisa acontecer logo no clique) e manda pelo WhatsApp. */
function SendWhatsapp({ k, onDone }: { k: Contract; onDone: (msg?: string) => void }) {
  const { clientById, company } = useStore();
  const client = clientById(k.clientId);
  const first = (client?.kind === 'PJ' && client.repName ? client.repName : client?.name ?? '').split(' ')[0];
  const [phone, setPhone] = useState(client?.phone ?? '');
  const [text, setText] = useState(
    `Olá${first ? `, ${first}` : ''}! Segue o contrato nº ${k.number} do evento ${k.title || k.eventType}, dia ${dateBR(k.eventDate)}, no ${company.name}. Qualquer dúvida estamos à disposição.`,
  );
  const [file, setFile] = useState<ContractFile | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    buildContractPdf(k, client, company).then((f) => { if (alive) setFile(f); }).catch((e) => setErr((e as Error).message));
    return () => { alive = false; };
  }, [k, client, company]);
  const direct = file ? canShareFile(file) : false;

  const go = async () => {
    if (!file) return;
    const r = await sendContractWhatsapp(file, text, phone);
    if (r === 'shared') onDone('Contrato compartilhado.');
    else if (r === 'fallback') onDone('PDF baixado e WhatsApp aberto: arraste o arquivo baixado para a conversa (ou use o clipe 📎) e envie.');
  };

  return (
    <div className="space-y-3">
      <Field label="WhatsApp do cliente"><Input value={phone} placeholder="(19) 99999-9999" onChange={(e) => setPhone(e.target.value)} /></Field>
      <Field label="Mensagem"><TextArea rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <p className="rounded-md bg-soft px-3 py-2 text-xs text-muted">
        {!file ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Preparando o PDF…</span>
          : direct ? <>No celular: toque em <b>Enviar</b>, escolha o <b>WhatsApp</b> e o contato. O PDF vai anexado com a mensagem.</>
          : <>No computador o WhatsApp não aceita anexo automático: ao clicar em <b>Enviar</b>, o PDF é baixado e a conversa{phone ? ' do cliente' : ''} abre com a mensagem pronta. Depois é só arrastar o arquivo para a conversa.</>}
      </p>
      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className="btn-outline" disabled={!file} onClick={() => file && downloadFile(file)}><FileDown className="h-4 w-4" /> Só baixar</button>
        <button className="btn-primary" disabled={!file} onClick={go}><MessageCircle className="h-4 w-4" /> Enviar</button>
      </div>
    </div>
  );
}
