import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, CheckCircle2, ChevronDown, Download, FileDown, FileSignature, Library, Loader2, MessageCircle, Plus, RefreshCw, Trash2, X, XCircle } from 'lucide-react';
import { contractTotal, newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, dateBR, plusDaysISO, todayISO } from '../lib/format';
import { downloadFile } from '../lib/contractPdf';
import { buildQuotePdf } from '../lib/quotePdf';
import { EVENT_TYPES, QUOTE_STATUS, type Client, type Contract, type Lead, type LeadStage, type Quote, type QuoteStatus } from '../lib/types';
import { Card, Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, Stat, TextArea } from '../components/ui';
import SendPdfWhatsapp from '../components/SendPdfWhatsapp';
import { fetchMeProposals, loadMeCatalog, refreshMeCatalog, type MeCatalog, type MeProposal, type MeTemplate } from '../lib/meeventos';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const digits = (s: string) => s.replace(/\D/g, '');
const stamp = () => { const d = new Date(); return `${todayISO()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Situação que aparece: o "Enviado"/"Rascunho" com a validade passada vira "Vencido". */
function quoteStatus(q: Quote, today = todayISO()): QuoteStatus | 'Vencido' {
  return (q.status === 'Enviado' || q.status === 'Rascunho') && q.validUntil && q.validUntil < today ? 'Vencido' : q.status;
}
const TONE: Record<string, string> = {
  Rascunho: 'bg-soft text-muted', Enviado: 'bg-info/10 text-info', Aprovado: 'bg-ok/10 text-ok', Recusado: 'bg-danger/10 text-danger', Vencido: 'bg-warn/15 text-warn',
};
function StatusBadge({ q }: { q: Quote }) {
  const s = quoteStatus(q);
  return <span className={clsx('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', TONE[s])}>{s}</span>;
}

/** Término = início + duração (para o contrato). */
function endTime(start?: string, hours?: number) {
  if (!start || !hours) return '';
  const [h, m] = start.split(':').map(Number);
  const t = (h * 60 + m + hours * 60) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export default function Orcamentos() {
  const { quotes } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const today = todayISO();
  const month = today.slice(0, 7);

  const rows = useMemo(() => {
    const t = norm(q);
    return quotes
      .filter((x) => (!status || quoteStatus(x, today) === status) && (!t || norm(`${x.number} ${x.name} ${x.phone} ${x.eventType}`).includes(t)))
      .sort((a, b) => b.number - a.number);
  }, [quotes, q, status, today]);

  const open = quotes.filter((x) => ['Rascunho', 'Enviado'].includes(quoteStatus(x, today)));
  const sentMonth = quotes.filter((x) => (x.sentAt ?? '').startsWith(month));
  const year = plusDaysISO(-365);
  const decided = quotes.filter((x) => x.createdAt >= year && ['Aprovado', 'Recusado', 'Vencido'].includes(quoteStatus(x, today)));
  const won = decided.filter((x) => x.status === 'Aprovado');
  const approved = quotes.filter((x) => x.status === 'Aprovado' && x.createdAt >= year);

  return (
    <>
      <PageHeader title="Orçamentos" subtitle="Propostas para os interessados: monte, mande pelo WhatsApp e transforme em contrato"
        action={<button className="btn-primary" onClick={() => navigate('/orcamentos/novo')}><Plus className="h-4 w-4" /> Novo orçamento</button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Em aberto" value={open.length} hint={`${brl(open.reduce((s, x) => s + contractTotal(x), 0))} em propostas`} />
        <Stat label="Enviados no mês" value={sentMonth.length} hint={brl(sentMonth.reduce((s, x) => s + contractTotal(x), 0))} />
        <Stat label="Aprovados (12 meses)" value={approved.length} tone="ok" hint={brl(approved.reduce((s, x) => s + contractTotal(x), 0))} />
        <Stat label="Taxa de aprovação (12 meses)" value={decided.length ? `${Math.round((won.length / decided.length) * 100)}%` : '—'} hint={`${won.length} aprovados de ${decided.length} decididos`} />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar nome, nº, telefone…" />
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'Todas as situações' }, ...QUOTE_STATUS, 'Vencido']} />
      </div>

      {!rows.length ? <Empty>{quotes.length ? 'Nada encontrado.' : <>Nenhum orçamento ainda. Clique em <b>Novo orçamento</b>, ou em <b>Fazer orçamento</b> num interessado do Funil de vendas.</>}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr><th className="th">Nº</th><th className="th">Para</th><th className="th">Evento</th><th className="th text-right">Total</th><th className="th">Validade</th><th className="th">Situação</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((x) => (
                <tr key={x.id} className="cursor-pointer hover:bg-soft" onClick={() => navigate(`/orcamentos/${x.id}`)}>
                  <td className="td font-semibold">{x.number}</td>
                  <td className="td"><p className="font-semibold">{x.name}</p><p className="text-xs text-muted">{x.phone}</p></td>
                  <td className="td whitespace-nowrap">{x.eventType}<span className="block text-xs text-muted">{x.eventDate ? dateBR(x.eventDate) : 'data a definir'}{x.guests ? ` · ${x.guests} conv.` : ''}</span></td>
                  <td className="td tabular whitespace-nowrap text-right font-semibold">{brl(contractTotal(x))}</td>
                  <td className={clsx('td whitespace-nowrap', quoteStatus(x, today) === 'Vencido' && 'text-warn')}>{x.validUntil ? dateBR(x.validUntil) : ''}</td>
                  <td className="td"><StatusBadge q={x} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

type Item = Quote['items'][number];
const asItem = (t: { description?: string; name?: string; qty?: number; price: number; details?: string }): Item =>
  ({ id: newId(), description: t.description ?? t.name ?? '', qty: t.qty ?? 1, price: t.price, details: t.details ?? '' });
/** Só a linha em branco do começo (nada escrito de verdade): pode ser trocada pelos itens do Me Eventos. */
const isBlank = (items: Item[]) => items.every((i) => !i.details?.trim() && (!i.description.trim() || i.description === 'Locação do espaço'));

/** Palavras do nome do modelo que combinam com o evento (tipo e dia da semana). */
const TYPE_WORD: Record<string, string> = { Casamento: 'CASA', '15 Anos': '15 ANOS|DEBUTANTE', 'Aniversário': 'ANIVERS', Formatura: 'FORMATURA', Corporativo: 'CORPORATIVO' };
const DAY_WORD = ['DOM', 'SEG', 'SEG', 'SEG', 'SEG', 'SEX', 'S[AÁ]B'];
function templateScore(t: MeTemplate, q: Pick<Quote, 'eventType' | 'eventDate'>) {
  const n = t.name.toUpperCase();
  const year = (q.eventDate ?? todayISO()).slice(0, 4);
  let s = 0;
  if (n.includes(year)) s += 4; else if (/20\d\d/.test(n)) s -= 2;
  if (TYPE_WORD[q.eventType] && new RegExp(TYPE_WORD[q.eventType]).test(n)) s += 3;
  if (q.eventDate && new RegExp(DAY_WORD[new Date(`${q.eventDate}T12:00:00`).getDay()]).test(n)) s += 2;
  return s;
}

/** Janela para escolher um modelo de orçamento do Me Eventos (nome, valor e o que está incluso). */
function MeTemplates({ quote, catalog, onCatalog, onPick }: {
  quote: Quote; catalog: MeCatalog | null; onCatalog: (c: MeCatalog | null) => void; onPick: (t: MeTemplate) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const refresh = useCallback(async () => {
    setBusy(true); setErr('');
    try { onCatalog(await refreshMeCatalog()); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [onCatalog]);
  useEffect(() => { if (!catalog?.items.length) void refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    const t = norm(q);
    return (catalog?.items ?? [])
      .filter((x) => !t || t.split(/\s+/).every((w) => norm(`${x.name} ${x.details}`).includes(w)))
      .map((x) => ({ x, s: templateScore(x, quote) + (t && t.split(/\s+/).every((w) => norm(x.name).includes(w)) ? 20 : 0) }))
      .sort((a, b) => b.s - a.s || a.x.name.localeCompare(b.x.name, 'pt-BR'));
  }, [catalog, q, quote]);
  const best = list[0]?.s ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar: casamento sábado 2027…" />
        <button className="btn-ghost h-9 px-2 text-xs" onClick={refresh} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Atualizar do Me Eventos</button>
      </div>
      {err && <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {catalog?.at && <p className="text-xs text-muted">{catalog.items.length} modelos · atualizados em {dateBR(catalog.at.slice(0, 10))}. Os que combinam com o tipo, o ano e o dia da semana do evento aparecem primeiro.</p>}
      {busy && !catalog && <p className="text-sm text-muted">Buscando os modelos no Me Eventos…</p>}
      <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto rounded-md border border-line">
        {list.map(({ x, s }) => (
          <li key={x.id} className="p-3">
            <div className="flex items-start gap-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === x.id ? '' : x.id)} aria-expanded={open === x.id}>
                <p className="text-sm font-semibold">{x.name}{s === best && best >= 5 && <span className="ml-2 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-semibold text-ok">combina com o evento</span>}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><span className="tabular font-semibold text-fg">{x.price ? brl(x.price) : 'valor a definir'}</span>{x.details && <> · ver o que está incluso <ChevronDown className={clsx('h-3 w-3 transition', open === x.id && 'rotate-180')} /></>}</p>
              </button>
              <button className="btn-primary h-8 shrink-0 px-3 text-xs" onClick={() => onPick(x)}><Plus className="h-3.5 w-3.5" /> Usar</button>
            </div>
            {open === x.id && x.details && <p className="mt-2 whitespace-pre-line rounded-md bg-soft p-3 text-xs">{x.details}</p>}
          </li>
        ))}
        {!list.length && !busy && <li className="p-4 text-sm text-muted">{catalog?.items.length ? 'Nenhum modelo encontrado.' : 'Nenhum modelo ainda. Clique em "Atualizar do Me Eventos".'}</li>}
      </ul>
    </div>
  );
}

/** Remonta o formulário ao trocar de orçamento. */
export function OrcamentoForm() {
  const { id } = useParams();
  return <QuoteEditor key={id} />;
}

function QuoteEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { quotes, leads, clients, contracts, company, save, remove, role, nextContractNumber } = useStore();
  const existing = id && id !== 'novo' ? quotes.find((x) => x.id === id) : undefined;
  const lead0 = leads.find((l) => l.id === params.get('lead'));

  const [k, setK] = useState<Quote>(() => existing ?? {
    id: newId(), number: 0, status: 'Rascunho', leadId: lead0?.id, clientId: lead0?.clientId,
    name: lead0?.name ?? '', phone: lead0?.phone ?? '', email: lead0?.email, eventType: lead0?.eventType ?? 'Casamento', eventDate: lead0?.eventDate,
    startTime: '', durationHours: 6, guests: lead0?.guests,
    items: [{ id: newId(), description: 'Locação do espaço', qty: 1, price: lead0?.value ?? 0, details: '' }],
    discount: 0, terms: company.quoteTerms, validUntil: plusDaysISO(Number(company.quoteValidity) || 15),
    notes: '', seller: lead0?.seller || user?.name, createdAt: todayISO(),
  });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [send, setSend] = useState<Quote | null>(null);
  const [del, setDel] = useState(false);
  const [meCatalog, setMeCatalog] = useState<MeCatalog | null>(null);
  const [picker, setPicker] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [proposals, setProposals] = useState<MeProposal[]>([]);
  const [usedProposal, setUsedProposal] = useState('');
  const set = <K extends keyof Quote>(key: K, v: Quote[K]) => { setK((p) => ({ ...p, [key]: v })); setMsg(''); setErr(''); };
  const setItem = (i: number, patch: Partial<Quote['items'][number]>) => set('items', k.items.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  useEffect(() => { loadMeCatalog().then(setMeCatalog).catch(() => {}); }, []);

  // Serviços já usados em outros orçamentos e contratos, e os modelos do Me Eventos (para escolher sem digitar de novo).
  const catalog = useMemo(() => {
    const m = new Map<string, { price: number; details?: string }>();
    for (const t of meCatalog?.items ?? []) m.set(t.name, { price: t.price, details: t.details });
    for (const src of [...contracts, ...quotes].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')))
      for (const it of src.items) if (it.description.trim() && it.price) m.set(it.description.trim(), { price: it.price, details: it.details });
    return m;
  }, [contracts, quotes, meCatalog]);

  // Orçamento do Me Eventos ligado ao interessado: os serviços, valores e descrições vêm de lá.
  const itemsRef = useRef(k.items);
  itemsRef.current = k.items;
  const meLead = leads.find((l) => l.id === k.leadId);
  const meBudget = meLead?.meId;
  const applyProposal = useCallback((p: MeProposal, all: MeProposal[]) => {
    setK((q) => ({ ...q, items: p.items.map(asItem) }));
    setUsedProposal(p.key);
    const value = meLead?.value;
    setMsg(`Serviços, valores e descrições puxados do orçamento nº ${meBudget} do Me Eventos${all.length > 1 ? ` (${p.label}, ${brl(p.total)})` : ''}.`
      + (value && Math.abs(value - p.total) >= 0.01 ? ` Lá o valor negociado é ${brl(value)}: se for o caso, coloque a diferença no desconto.` : ''));
  }, [meBudget, meLead?.value]);
  const pullMe = useCallback(async (auto = false) => {
    if (!meBudget) return;
    setPulling(true); setErr('');
    try {
      const list = (await fetchMeProposals(meBudget, meLead?.value)).filter((p) => p.items.length);
      setProposals(list);
      if (!list.length) { if (!auto) setErr(`O orçamento nº ${meBudget} do Me Eventos não tem serviços cadastrados.`); return; }
      if (!auto || isBlank(itemsRef.current)) applyProposal(list.find((p) => p.main) ?? list[0], list);
    } catch (e) { if (!auto) setErr((e as Error).message); } finally { setPulling(false); }
  }, [meBudget, meLead?.value, applyProposal]);
  // Orçamento novo feito a partir de um interessado do Me Eventos: já traz os itens de lá.
  useEffect(() => { if (!existing && meBudget) void pullMe(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [confirmPull, setConfirmPull] = useState(false);

  const pickTemplate = (t: MeTemplate) => {
    setK((p) => ({ ...p, items: isBlank(p.items) ? [asItem(t)] : [...p.items, asItem(t)] }));
    setPicker(false);
    setMsg(`"${t.name}" adicionado com a descrição do Me Eventos.`);
  };

  // O PDF do envio é montado do orçamento como estava ao abrir a janela.
  const build = useCallback(() => buildQuotePdf(send as Quote, company), [send, company]);
  const first = k.name.trim().split(/\s|&/)[0];

  if (id && id !== 'novo' && !existing) return <Empty>Orçamento não encontrado. <Link to="/orcamentos" className="font-semibold text-primary">Voltar</Link></Empty>;

  const total = contractTotal(k);
  const lead = leads.find((l) => l.id === k.leadId && !l.deleted);
  const contract = contracts.find((c) => c.id === k.contractId);
  const sameDay = k.eventDate ? contracts.filter((c) => c.eventDate === k.eventDate && c.status !== 'Cancelado' && c.id !== k.contractId) : [];
  const nextNumber = () => quotes.reduce((m, x) => Math.max(m, x.number || 0), 0) + 1;

  /** Mantém o interessado do funil em dia com o orçamento (cria um, se ainda não existe). */
  const syncLead = (q: Quote, event?: string, stage?: LeadStage) => {
    const base: Lead | undefined = leads.find((l) => l.id === q.leadId);
    const now = todayISO();
    const lead: Lead = base ?? { id: newId(), name: q.name, phone: q.phone, email: q.email, eventType: q.eventType, stage: 'Em contato', stageAt: now, seller: q.seller, createdAt: now, history: [] };
    const history = [...(lead.history ?? [])];
    let nextStage = lead.stage;
    if (stage && stage !== lead.stage) { history.unshift({ id: newId(), at: stamp(), by: user?.name, text: `Etapa: ${lead.stage} → ${stage}` }); nextStage = stage; }
    if (event) history.unshift({ id: newId(), at: stamp(), by: user?.name, text: event });
    const next: Lead = {
      ...lead, deleted: undefined, history, stage: nextStage, stageAt: nextStage !== lead.stage ? now : lead.stageAt,
      value: contractTotal(q), eventDate: q.eventDate ?? lead.eventDate, guests: q.guests ?? lead.guests, eventType: q.eventType,
      phone: lead.phone || q.phone, email: lead.email || q.email, clientId: q.clientId ?? lead.clientId, contractId: q.contractId ?? lead.contractId,
    };
    if (!base) history.unshift({ id: newId(), at: stamp(), by: user?.name, text: `Criado pelo orçamento nº ${q.number}.` });
    save('leads', next);
    return next.id;
  };

  const persist = (patch: Partial<Quote> = {}, event?: string, stage?: LeadStage): Quote | null => {
    const q0: Quote = { ...k, ...patch, name: k.name.trim(), items: k.items.filter((i) => i.description.trim() || i.price) };
    if (!q0.name) { setErr('Preencha para quem é o orçamento.'); return null; }
    if (!q0.items.length) { setErr('Coloque pelo menos um serviço.'); return null; }
    const q: Quote = { ...q0, number: q0.number || nextNumber() };
    q.leadId = syncLead(q, event, stage);
    save('quotes', q);
    setK(q);
    if (!existing) navigate(`/orcamentos/${q.id}`, { replace: true });
    return q;
  };

  const openStages: LeadStage[] = ['Novo', 'Em contato', 'Visita agendada'];
  const markSent = () => {
    const s = persist({ status: k.status === 'Rascunho' ? 'Enviado' : k.status, sentAt: k.sentAt ?? todayISO() }, `Orçamento nº ${k.number || nextNumber()} enviado (${brl(total)}).`,
      lead && !openStages.includes(lead.stage) ? undefined : 'Proposta enviada');
    if (s) setMsg('Orçamento marcado como enviado.');
  };

  /** Aprovado: cadastra o cliente (se precisar) e cria o contrato com os mesmos serviços e valores. */
  const toContract = () => {
    if (contract) { navigate(`/contratos/${contract.id}`); return; }
    let clientId = k.clientId && clients.some((c) => c.id === k.clientId) ? k.clientId : undefined;
    if (!clientId) {
      const same = clients.find((c) => norm(c.name) === norm(k.name) || (digits(k.phone).length >= 8 && digits(c.phone) === digits(k.phone)));
      if (same) clientId = same.id;
      else {
        const c: Client = { id: newId(), kind: 'PF', name: k.name.trim(), doc: '', phone: k.phone, email: k.email ?? '', address: '', city: '', createdAt: todayISO() };
        save('clients', c); clientId = c.id;
      }
    }
    const c: Contract = {
      id: newId(), number: nextContractNumber(), clientId, eventType: k.eventType, title: `${k.eventType} ${k.name.trim()}`, eventDate: k.eventDate ?? '',
      startTime: k.startTime || '19:00', endTime: endTime(k.startTime || '19:00', k.durationHours), guests: k.guests ?? 0, durationHours: k.durationHours,
      items: k.items.filter((i) => i.description.trim() || i.price).map((i) => ({ ...i, id: newId() })), discount: k.discount, installments: [], status: 'Orçamento',
      clauses: company.contractTemplate, contractDate: todayISO(), notes: [k.notes, `Gerado do orçamento nº ${k.number}.`].filter(Boolean).join('\n'), seller: k.seller, createdAt: todayISO(),
    };
    save('contracts', c);
    const q = persist({ status: 'Aprovado', clientId, contractId: c.id }, `Orçamento nº ${k.number} aprovado: contrato nº ${c.number} criado.`, 'Negociação');
    if (q) navigate(`/contratos/${c.id}${q.leadId ? `?lead=${q.leadId}` : ''}`);
  };


  return (
    <>
      <Link to="/orcamentos" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Orçamentos</Link>
      <PageHeader title={existing ? `Orçamento nº ${k.number}` : 'Novo orçamento'} subtitle={k.name || undefined}
        action={<div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={async () => { const q = persist(); if (q) downloadFile(await buildQuotePdf(q, company)); }}><FileDown className="h-4 w-4" /> Gerar PDF</button>
          <button className="btn-outline" onClick={() => { const q = persist(); if (q) setSend(q); }}><MessageCircle className="h-4 w-4" /> Enviar por WhatsApp</button>
          <button className="btn-primary" onClick={() => { if (persist()) setMsg('Orçamento salvo.'); }}>Salvar</button>
        </div>} />
      {err && <p className="mb-4 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {msg && <p className="mb-4 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{msg}</p>}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Para quem">
            <div className="grid gap-3 sm:grid-cols-6">
              <div className="sm:col-span-3"><Field label="Nome"><Input value={k.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Ana e Pedro" /></Field></div>
              <div className="sm:col-span-3"><Field label="Puxar de um cliente cadastrado">
                <Select value={k.clientId ?? ''} onChange={(e) => { const c = clients.find((x) => x.id === e.target.value); setK((p) => ({ ...p, clientId: c?.id, ...(c ? { name: c.name, phone: c.phone || p.phone, email: c.email || p.email } : {}) })); }}
                  options={[{ value: '', label: 'Não é cliente ainda' }, ...[...clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: c.name }))]} />
              </Field></div>
              <div className="sm:col-span-3"><Field label="WhatsApp / telefone"><Input value={k.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" /></Field></div>
              <div className="sm:col-span-3"><Field label="E-mail"><Input value={k.email ?? ''} onChange={(e) => set('email', e.target.value)} type="email" /></Field></div>
            </div>
            {lead && <p className="mt-2 text-xs text-muted">Ligado ao funil de vendas: <Link to="/funil" className="font-semibold text-primary">{lead.name}</Link> (etapa {lead.stage}).</p>}
          </Card>

          <Card title="Evento">
            <div className="grid gap-3 sm:grid-cols-6">
              <div className="sm:col-span-2"><Field label="Tipo de evento"><Select value={k.eventType} onChange={(e) => set('eventType', e.target.value)} options={EVENT_TYPES} /></Field></div>
              <div className="sm:col-span-2"><Field label="Data do evento"><Input type="date" value={k.eventDate ?? ''} onChange={(e) => set('eventDate', e.target.value || undefined)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Convidados"><NumberInput decimals={0} value={k.guests ?? 0} onValue={(n) => set('guests', n || undefined)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Início"><Input type="time" value={k.startTime ?? ''} onChange={(e) => set('startTime', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Duração (horas)"><NumberInput decimals={0} value={k.durationHours ?? 0} onValue={(n) => set('durationHours', n || undefined)} /></Field></div>
            </div>
            {k.eventDate && (sameDay.length
              ? <p className="mt-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">Atenção: a data {dateBR(k.eventDate)} já tem {sameDay.map((c) => `${c.title || 'evento'} (contrato nº ${c.number}, ${c.status})`).join(', ')}.</p>
              : <p className="mt-3 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">Data {dateBR(k.eventDate)} livre: nenhum contrato nesse dia.</p>)}
          </Card>

          <Card title="Serviços e valores">
            <div className="mb-3 flex flex-wrap gap-2">
              <button className="btn-outline h-9 text-xs" onClick={() => setPicker(true)}><Library className="h-4 w-4" /> Modelos do Me Eventos</button>
              {meBudget && <button className="btn-outline h-9 text-xs" disabled={pulling} onClick={() => (isBlank(k.items) ? pullMe() : setConfirmPull(true))}>
                {pulling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Puxar itens do orçamento nº {meBudget} do Me Eventos</button>}
            </div>
            {proposals.length > 1 && (
              <div className="mb-3 rounded-md bg-soft p-3 text-xs">
                <p className="mb-2 text-muted">No Me Eventos este orçamento tem {proposals.length} propostas. Clique para trocar:</p>
                <div className="flex flex-wrap gap-2">
                  {proposals.map((p) => (
                    <button key={p.key} onClick={() => applyProposal(p, proposals)} aria-pressed={usedProposal === p.key}
                      className={clsx('rounded-md border px-3 py-1.5 text-left', usedProposal === p.key ? 'border-primary bg-primary/10' : 'border-line bg-card hover:border-primary')}>
                      <span className="font-semibold">{p.label}</span>{p.date && <span className="text-muted"> · {dateBR(p.date)}</span>} · <span className="tabular font-semibold">{brl(p.total)}</span>
                      <span className="block max-w-[16rem] truncate text-muted">{p.items.map((i) => i.description).join(' + ')}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <datalist id="servicos">{[...catalog.keys()].map((d) => <option key={d} value={d} />)}</datalist>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr><th className="th">Descrição</th><th className="th w-20">Qtd</th><th className="th w-36">Valor unit.</th><th className="th w-32 text-right">Total</th><th className="w-8" /></tr></thead>
                <tbody>
                  {k.items.map((it, i) => (
                    <tr key={it.id}>
                      <td className="py-1 pr-2">
                        <Input list="servicos" value={it.description} placeholder="Ex.: Locação do espaço (6 horas)"
                          onChange={(e) => { const c = catalog.get(e.target.value.trim()); setItem(i, { description: e.target.value, ...(c ? { price: it.price && it.description !== 'Locação do espaço' ? it.price : c.price, details: it.details?.trim() ? it.details : c.details } : {}) }); }} />
                        <TextArea rows={it.details && it.details.split('\n').length > 2 ? 6 : 2} className="mt-1 text-xs" placeholder="O que está incluso (sai na proposta)" value={it.details ?? ''} onChange={(e) => setItem(i, { details: e.target.value })} />
                      </td>
                      <td className="py-1 pr-2 align-top"><NumberInput decimals={2} value={it.qty} onValue={(n) => setItem(i, { qty: n })} /></td>
                      <td className="py-1 pr-2 align-top"><NumberInput money value={it.price} onValue={(n) => setItem(i, { price: n })} /></td>
                      <td className="tabular py-1 pt-3 text-right align-top">{brl(it.qty * it.price)}</td>
                      <td className="py-1 text-right align-top"><button className="btn-ghost h-8 px-2 text-muted" onClick={() => set('items', k.items.filter((_, j) => j !== i))} aria-label="Remover serviço"><X className="h-4 w-4" /></button></td>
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

          <Card title="Condições">
            <div className="grid gap-3 sm:grid-cols-6">
              <div className="sm:col-span-6"><Field label="Condições de pagamento"><TextArea rows={3} value={k.terms} onChange={(e) => set('terms', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Válido até"><Input type="date" value={k.validUntil} onChange={(e) => set('validUntil', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field label="Vendedor(a)"><Input value={k.seller ?? ''} onChange={(e) => set('seller', e.target.value)} /></Field></div>
              <div className="sm:col-span-6"><Field label="Observações (saem na proposta)"><TextArea rows={2} value={k.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Ex.: valor especial para sexta-feira; decoração por conta do cliente…" /></Field></div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Situação">
            <div className="flex items-center justify-between gap-2"><StatusBadge q={k} /><span className="text-xs text-muted">{k.sentAt ? `Enviado em ${dateBR(k.sentAt)}` : 'Ainda não enviado'}</span></div>
            <div className="mt-4 grid gap-2">
              {k.status === 'Rascunho' && <button className="btn-outline" onClick={markSent}>Marcar como enviado</button>}
              {contract ? <button className="btn-primary" onClick={() => navigate(`/contratos/${contract.id}`)}><FileSignature className="h-4 w-4" /> Ver contrato nº {contract.number}</button>
                : <button className="btn-primary" onClick={toContract}><CheckCircle2 className="h-4 w-4" /> Aprovado: gerar contrato</button>}
              {k.status !== 'Recusado' && !contract && <button className="btn-outline text-danger" onClick={() => { if (persist({ status: 'Recusado' }, `Orçamento nº ${k.number} recusado.`)) setMsg('Orçamento marcado como recusado. No funil, o interessado continua na etapa atual: mova para Perdido se for o caso.'); }}><XCircle className="h-4 w-4" /> Cliente recusou</button>}
              {k.status === 'Recusado' && <button className="btn-ghost text-xs" onClick={() => { if (persist({ status: k.sentAt ? 'Enviado' : 'Rascunho' })) setMsg('Orçamento reaberto.'); }}>Reabrir orçamento</button>}
            </div>
            <p className="mt-3 text-xs text-muted">"Gerar contrato" cadastra o cliente (se ainda não existir) e cria o contrato com os mesmos serviços e valores. Lá você completa os dados e as parcelas.</p>
          </Card>
          {existing && role === 'Diretoria' && <button className="btn-ghost h-9 px-2 text-xs text-danger" onClick={() => setDel(true)}><Trash2 className="h-3.5 w-3.5" /> Apagar orçamento</button>}
        </div>
      </div>

      <Modal open={!!send} title="Enviar orçamento por WhatsApp" onClose={() => setSend(null)}>
        {send && <SendPdfWhatsapp build={build} phone={send.phone} onDone={(m) => { setSend(null); if (m) setMsg(m); }} onSent={markSent}
          message={`Olá${first ? `, ${first}` : ''}! Segue o orçamento nº ${send.number} para o seu ${send.eventType.toLowerCase()}${send.eventDate ? ` no dia ${dateBR(send.eventDate)}` : ''} no ${company.name}. Ele é válido até ${dateBR(send.validUntil)}. Qualquer dúvida estou à disposição!`} />}
      </Modal>
      <Modal open={picker} title="Modelos de orçamento do Me Eventos" onClose={() => setPicker(false)}>
        {picker && <MeTemplates quote={k} catalog={meCatalog} onCatalog={setMeCatalog} onPick={pickTemplate} />}
      </Modal>
      <Confirm open={confirmPull} title="Puxar itens do Me Eventos" message={<>Trocar os serviços deste orçamento pelos do orçamento nº {meBudget} do Me Eventos (com os valores e as descrições de lá)?</>}
        confirmLabel="Trocar" onCancel={() => setConfirmPull(false)} onConfirm={() => { setConfirmPull(false); void pullMe(); }} />
      <Confirm open={del} title="Apagar orçamento" message={<>Apagar o orçamento nº {k.number}?</>} onCancel={() => setDel(false)} onConfirm={() => { remove('quotes', k.id); navigate('/orcamentos'); }} />
    </>
  );
}
