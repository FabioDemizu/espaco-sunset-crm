import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { Calculator, CalendarPlus, FileSignature, List, MessageCircle, Plus, SquareKanban, Trash2 } from 'lucide-react';
import { contractTotal, newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, dateBR, plusDaysISO, todayISO, whatsappLink } from '../lib/format';
import { EVENT_TYPES, LEAD_SOURCES, LEAD_STAGES, LOST_REASONS, type Client, type Lead, type LeadStage } from '../lib/types';
import { Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, Stat, TextArea } from '../components/ui';

const OPEN: LeadStage[] = ['Novo', 'Em contato', 'Visita agendada', 'Proposta enviada', 'Negociação'];
const STAGE_TONE: Record<LeadStage, string> = {
  Novo: 'border-t-sky-500', 'Em contato': 'border-t-indigo-500', 'Visita agendada': 'border-t-violet-500', 'Proposta enviada': 'border-t-amber-500',
  'Negociação': 'border-t-orange-500', Fechado: 'border-t-emerald-600', Perdido: 'border-t-zinc-400',
};
const PAGE = 40;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nowLocal = () => { const d = new Date(); return `${todayISO()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const whenBR = (at: string) => `${dateBR(at.slice(0, 10))}${at.length > 10 ? ` ${at.slice(11, 16)}` : ''}`;

/** Situação do próximo contato: atrasado, hoje ou futuro. */
function followTone(l: Lead, today: string) {
  if (!l.nextContact || !OPEN.includes(l.stage)) return '';
  if (l.nextContact < today) return 'text-danger';
  if (l.nextContact === today) return 'text-warn';
  return 'text-muted';
}

/** Ordem dentro da coluna: quem precisa de retorno primeiro. */
const byFollow = (a: Lead, b: Lead) => (a.nextContact ?? '9999').localeCompare(b.nextContact ?? '9999') || (a.eventDate ?? '9999').localeCompare(b.eventDate ?? '9999');

export default function Funil() {
  const { leads: all, save, saveMany } = useStore();
  const { user } = useAuth();
  // Excluídos ficam guardados (a sincronização do Me Eventos não traz de volta), mas não aparecem.
  const leads = useMemo(() => all.filter((l) => !l.deleted), [all]);
  const [undo, setUndo] = useState<Lead[] | null>(null);
  /** Exclui (um ou vários) e oferece "Desfazer" por alguns segundos. */
  const trash = async (list: Lead[]) => {
    if (!list.length) return;
    const at = todayISO();
    await saveMany('leads', list.map((l) => ({ ...l, deleted: true, deletedAt: at, deletedBy: user?.name })));
    setEdit(null); setUndo(list);
    setTimeout(() => setUndo((u) => (u === list ? null : u)), 10000);
  };
  const today = todayISO();
  const [q, setQ] = useState('');
  const [seller, setSeller] = useState('');
  const [type, setType] = useState('');
  const [view, setView] = useState<'quadro' | 'lista'>('quadro');
  const [onlyDue, setOnlyDue] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [edit, setEdit] = useState<Lead | null>(null);
  const [limit, setLimit] = useState<Record<string, number>>({});
  const [drag, setDrag] = useState('');
  const [over, setOver] = useState('');

  const sellers = useMemo(() => [...new Set(leads.map((l) => l.seller?.trim()).filter(Boolean) as string[])].sort(), [leads]);

  const filtered = useMemo(() => {
    const t = norm(q.trim());
    return leads.filter((l) => {
      if (seller && l.seller?.trim() !== seller) return false;
      if (type && l.eventType !== type) return false;
      if (onlyDue && !(OPEN.includes(l.stage) && l.nextContact && l.nextContact <= today)) return false;
      if (t && !norm(`${l.name} ${l.phone} ${l.email ?? ''} ${l.notes ?? ''}`).includes(t) && !l.phone.replace(/\D/g, '').includes(t.replace(/\D/g, '') || '§')) return false;
      return true;
    });
  }, [leads, q, seller, type, onlyDue, today]);

  // Fechados e perdidos: por padrão só os de eventos que ainda vão acontecer / dos últimos 30 dias.
  const recent = plusDaysISO(-30);
  const visible = (l: Lead) => OPEN.includes(l.stage) || showClosed || !!q
    || (l.stage === 'Fechado' ? (l.eventDate ?? '') >= today : (l.stageAt ?? '') >= recent && l.lostReason !== 'Data do evento passou' && l.lostReason !== 'Sem resposta');

  const columns = useMemo(() => LEAD_STAGES.map((s) => ({ stage: s, all: filtered.filter((l) => l.stage === s).sort(byFollow) })), [filtered]);

  // Indicadores
  const open = leads.filter((l) => OPEN.includes(l.stage) && (!l.eventDate || l.eventDate >= today));
  const due = open.filter((l) => l.nextContact && l.nextContact <= today);
  const year = plusDaysISO(-365);
  const decided = leads.filter((l) => (l.stage === 'Fechado' || l.stage === 'Perdido') && (l.stageAt ?? l.createdAt) >= year && l.lostReason !== 'Data do evento passou');
  const won = decided.filter((l) => l.stage === 'Fechado');
  const month = today.slice(0, 7);
  const wonMonth = leads.filter((l) => l.stage === 'Fechado' && (l.stageAt ?? '').startsWith(month));

  const move = (l: Lead, stage: LeadStage) => {
    if (l.stage === stage) return;
    if (stage === 'Perdido') { setEdit({ ...l, stage, lostReason: l.lostReason ?? '' }); return; }
    save('leads', withStage(l, stage, user?.name));
  };

  const onDrop = (e: DragEvent, stage: LeadStage) => {
    e.preventDefault(); setOver('');
    const l = leads.find((x) => x.id === (e.dataTransfer.getData('text/plain') || drag));
    if (l) move(l, stage);
    setDrag('');
  };

  const blank = (): Lead => ({ id: newId(), name: '', phone: '', eventType: 'Casamento', stage: 'Novo', stageAt: today, seller: user?.name, nextContact: today, createdAt: today, history: [] });

  return (
    <>
      <PageHeader title="Funil de vendas" subtitle="Interessados e orçamentos, do primeiro contato ao contrato"
        action={<button className="btn-primary" onClick={() => setEdit(blank())}><Plus className="h-4 w-4" /> Novo interessado</button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Em negociação" value={open.length} hint={`${brl(open.reduce((s, l) => s + (l.value ?? 0), 0))} em propostas`} />
        <button className="text-left" onClick={() => { setOnlyDue((v) => !v); setView('lista'); }}>
          <Stat label="Retornos para hoje" value={due.length} tone={due.length ? 'danger' : undefined} hint={onlyDue ? 'Mostrando só eles · clique para ver todos' : 'Atrasados + de hoje · clique para ver'} />
        </button>
        <Stat label="Fechados no mês" value={wonMonth.length} tone="ok" hint={brl(wonMonth.reduce((s, l) => s + (l.value ?? 0), 0))} />
        <Stat label="Taxa de conversão (12 meses)" value={decided.length ? `${Math.round((won.length / decided.length) * 100)}%` : '—'} hint={`${won.length} fechados de ${decided.length} decididos`} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar nome, telefone…" />
        <Select className="w-auto" value={seller} onChange={(e) => setSeller(e.target.value)} options={[{ value: '', label: 'Todos os vendedores' }, ...sellers]} />
        <Select className="w-auto" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: 'Todos os eventos' }, ...EVENT_TYPES]} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} /> Só retornos de hoje</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Mostrar encerrados antigos</label>
        <div className="ml-auto flex rounded-md border border-line p-0.5">
          <button className={clsx('btn-ghost h-8 px-2 text-xs', view === 'quadro' && 'bg-soft')} onClick={() => setView('quadro')}><SquareKanban className="h-4 w-4" /> Quadro</button>
          <button className={clsx('btn-ghost h-8 px-2 text-xs', view === 'lista' && 'bg-soft')} onClick={() => setView('lista')}><List className="h-4 w-4" /> Lista</button>
        </div>
      </div>

      {!leads.length && <Empty>Nenhum interessado ainda. Clique em <b>Novo interessado</b>, ou sincronize o Me Eventos em Configurações para trazer os orçamentos.</Empty>}

      {leads.length > 0 && view === 'quadro' && (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
          {columns.map(({ stage, all }) => {
            const shown = all.filter(visible);
            const max = limit[stage] ?? PAGE;
            return (
              <section key={stage} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver('')} onDrop={(e) => onDrop(e, stage)}
                className={clsx('flex w-72 shrink-0 snap-start flex-col rounded-lg border border-t-4 border-line bg-soft/50', STAGE_TONE[stage], over === stage && 'ring-2 ring-primary')}>
                <header className="flex items-baseline justify-between px-3 py-2">
                  <h2 className="text-sm font-semibold">{stage} <span className="font-normal text-muted">{shown.length}{shown.length !== all.length ? ` de ${all.length}` : ''}</span></h2>
                  <span className="text-xs text-muted">{brl(shown.reduce((s, l) => s + (l.value ?? 0), 0)).replace(',00', '')}</span>
                </header>
                <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                  {shown.slice(0, max).map((l) => (
                    <LeadCard key={l.id} l={l} today={today} onOpen={() => setEdit(l)} onDrag={() => setDrag(l.id)} onMove={(s) => move(l, s)} onDelete={() => trash([l])} />
                  ))}
                  {shown.length > max && <button className="btn-ghost h-8 text-xs" onClick={() => setLimit((m) => ({ ...m, [stage]: max + PAGE }))}>Mostrar mais {Math.min(PAGE, shown.length - max)}</button>}
                  {!shown.length && <p className="px-1 py-4 text-center text-xs text-muted">{all.length ? 'Encerrados antigos escondidos' : 'Arraste um card para cá'}</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {leads.length > 0 && view === 'lista' && <LeadTable leads={filtered.filter(visible).sort(byFollow)} today={today} onOpen={setEdit} onDelete={trash} />}

      {edit && <LeadModal key={edit.id} lead={edit} onClose={() => setEdit(null)} onDelete={(l) => trash([l])} />}

      {undo && (
        <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-fg px-4 py-3 text-sm text-bg shadow-lg" role="status">
          <span>{undo.length === 1 ? `"${undo[0].name}" excluído do funil.` : `${undo.length} interessados excluídos do funil.`}</span>
          <button className="font-semibold text-accent" onClick={async () => { const u = undo; setUndo(null); await saveMany('leads', u); }}>Desfazer</button>
        </div>
      )}
    </>
  );
}

/** Muda a etapa e registra no histórico. */
function withStage(l: Lead, stage: LeadStage, by?: string, extra?: string): Lead {
  const note = { id: newId(), at: nowLocal(), by, text: `Etapa: ${l.stage} → ${stage}${extra ? ` (${extra})` : ''}` };
  return { ...l, stage, stageAt: todayISO(), lostReason: stage === 'Perdido' ? l.lostReason : undefined, history: [note, ...(l.history ?? [])] };
}

function LeadCard({ l, today, onOpen, onDrag, onMove, onDelete }: { l: Lead; today: string; onOpen: () => void; onDrag: () => void; onMove: (s: LeadStage) => void; onDelete: () => void }) {
  const tone = followTone(l, today);
  return (
    <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); onDrag(); }}
      className="group relative cursor-pointer rounded-md border border-line bg-card p-2.5 text-sm shadow-sm hover:border-primary" onClick={onOpen}>
      <button className="absolute right-1 top-1 hidden rounded p-1 text-muted hover:bg-danger/10 hover:text-danger group-hover:block" title="Excluir do funil" aria-label={`Excluir ${l.name}`}
        onClick={(e) => { e.stopPropagation(); if (confirm(`Excluir "${l.name}" do funil?`)) onDelete(); }}><Trash2 className="h-3.5 w-3.5" /></button>
      <p className="truncate pr-5 font-semibold">{l.name || 'Sem nome'}</p>
      <p className="truncate text-xs text-muted">{l.eventType}{l.eventDate ? ` · ${dateBR(l.eventDate)}` : ''}{l.guests ? ` · ${l.guests} conv.` : ''}</p>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold">{l.value ? brl(l.value).replace(',00', '') : ''}</span>
        {l.stage === 'Perdido' ? <span className="truncate text-muted">{l.lostReason}</span>
          : l.nextContact && OPEN.includes(l.stage) ? <span className={clsx('font-semibold', tone)}>{l.nextContact < today ? 'Atrasado · ' : l.nextContact === today ? 'Hoje · ' : 'Retorno '}{dateBR(l.nextContact).slice(0, 5)}</span> : null}
      </div>
      {l.seller && <p className="mt-1 truncate text-[11px] text-muted">{l.seller}</p>}
      {/* No celular não dá para arrastar: muda a etapa por aqui. */}
      <select className="input mt-2 h-7 py-0 text-xs sm:hidden" value={l.stage} onClick={(e) => e.stopPropagation()} onChange={(e) => onMove(e.target.value as LeadStage)} aria-label="Etapa">
        {LEAD_STAGES.map((s) => <option key={s}>{s}</option>)}
      </select>
    </article>
  );
}

function LeadTable({ leads, today, onOpen, onDelete }: { leads: Lead[]; today: string; onOpen: (l: Lead) => void; onDelete: (l: Lead[]) => void }) {
  const [max, setMax] = useState(100);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState(false);
  if (!leads.length) return <Empty>Nada encontrado com esses filtros.</Empty>;
  const page = leads.slice(0, max);
  const chosen = leads.filter((l) => sel.has(l.id));
  const allOn = page.length > 0 && page.every((l) => sel.has(l.id));
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <div className="card overflow-x-auto">
      {chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-soft px-4 py-2 text-sm">
          <span><b>{chosen.length}</b> selecionado(s)</span>
          <button className="btn-ghost h-8 px-2 text-xs text-danger" onClick={() => setAsk(true)}><Trash2 className="h-3.5 w-3.5" /> Excluir selecionados</button>
          <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setSel(new Set())}>Limpar seleção</button>
        </div>
      )}
      <table className="w-full text-sm">
        <thead><tr><th className="th w-8"><input type="checkbox" checked={allOn} aria-label="Selecionar todos" onChange={() => setSel(allOn ? new Set() : new Set(page.map((l) => l.id)))} /></th><th className="th">Nome</th><th className="th">Etapa</th><th className="th">Evento</th><th className="th text-right">Valor</th><th className="th">Retorno</th><th className="th">Vendedor</th><th className="th"></th></tr></thead>
        <tbody className="divide-y divide-line">
          {leads.slice(0, max).map((l) => (
            <tr key={l.id} className={clsx('cursor-pointer hover:bg-soft', sel.has(l.id) && 'bg-soft')} onClick={() => onOpen(l)}>
              <td className="td" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Selecionar ${l.name}`} /></td>
              <td className="td"><p className="font-semibold">{l.name}</p><p className="text-xs text-muted">{l.phone}</p></td>
              <td className="td whitespace-nowrap">{l.stage}{l.stage === 'Perdido' && l.lostReason ? <span className="block text-xs text-muted">{l.lostReason}</span> : null}</td>
              <td className="td whitespace-nowrap">{l.eventType}<span className="block text-xs text-muted">{l.eventDate ? dateBR(l.eventDate) : 'sem data'}{l.guests ? ` · ${l.guests} conv.` : ''}</span></td>
              <td className="td tabular whitespace-nowrap text-right">{l.value ? brl(l.value) : ''}</td>
              <td className={clsx('td whitespace-nowrap font-semibold', followTone(l, today))}>{OPEN.includes(l.stage) && l.nextContact ? dateBR(l.nextContact) : ''}</td>
              <td className="td">{l.seller}</td>
              <td className="td" onClick={(e) => e.stopPropagation()}>
                {l.phone && <a className="btn-ghost h-8 px-2" href={whatsappLink(l.phone, `Olá ${l.name.split(' ')[0]}, tudo bem? Aqui é do Espaço Sunset.`)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle className="h-4 w-4" /></a>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {leads.length > max && <button className="btn-ghost m-2 h-8 text-xs" onClick={() => setMax(max + 100)}>Mostrar mais ({leads.length - max} restantes)</button>}
      <Confirm open={ask} title="Excluir do funil" confirmLabel="Excluir" onCancel={() => setAsk(false)}
        message={<>Excluir <b>{chosen.length}</b> interessado(s) do funil? Logo depois aparece a opção <b>Desfazer</b>.</>}
        onConfirm={() => { setAsk(false); onDelete(chosen); setSel(new Set()); }} />
    </div>
  );
}

function LeadModal({ lead, onClose, onDelete }: { lead: Lead; onClose: () => void; onDelete: (l: Lead) => void }) {
  const { leads, clients, quotes, save } = useStore();
  const myQuotes = quotes.filter((x) => x.leadId === lead.id).sort((a, b) => b.number - a.number);
  const { user } = useAuth();
  const navigate = useNavigate();
  const original = leads.find((x) => x.id === lead.id);
  const [l, setL] = useState<Lead>(lead);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [del, setDel] = useState(false);
  const [visit, setVisit] = useState<{ date: string; start: string } | null>(null);
  const set = <K extends keyof Lead>(k: K, v: Lead[K]) => { setL((p) => ({ ...p, [k]: v })); setErr(''); };

  const validate = () => {
    if (!l.name.trim()) { setErr('Preencha o nome.'); return false; }
    if (l.stage === 'Perdido' && !l.lostReason) { setErr('Escolha o motivo da perda.'); return false; }
    return true;
  };

  /** Monta o registro final: etapa nova entra no histórico, anotação digitada também. */
  const build = (patch: Partial<Lead> = {}): Lead => {
    let next: Lead = { ...l, ...patch, name: l.name.trim() };
    const prevStage = original?.stage ?? lead.stage;
    if (original && next.stage !== prevStage) next = withStage({ ...next, stage: prevStage }, next.stage, user?.name, next.stage === 'Perdido' ? next.lostReason : undefined);
    if (next.stage !== 'Perdido') delete next.lostReason;
    if (note.trim()) next = { ...next, history: [{ id: newId(), at: nowLocal(), by: user?.name, text: note.trim() }, ...(next.history ?? [])] };
    return next;
  };

  const submit = () => { if (!validate()) return; save('leads', build()); onClose(); };

  const addNote = () => {
    if (!note.trim()) return;
    const h = { id: newId(), at: nowLocal(), by: user?.name, text: note.trim() };
    const next = { ...l, history: [h, ...(l.history ?? [])] };
    setL(next); setNote('');
    if (original) save('leads', { ...original, history: next.history });
  };

  const scheduleVisit = () => {
    if (!visit || !validate()) return;
    save('appointments', { id: newId(), title: `Visita ao espaço · ${l.name.trim()}`, kind: 'Visita', date: visit.date, start: visit.start, end: '', clientId: l.clientId,
      assignee: l.seller || user?.name, notes: [l.phone && `Telefone: ${l.phone}`, l.eventDate && `Evento: ${l.eventType} em ${dateBR(l.eventDate)}`, l.guests && `${l.guests} convidados`].filter(Boolean).join(' · '), createdBy: user?.name });
    save('leads', build({ stage: 'Visita agendada', nextContact: visit.date }));
    onClose();
  };

  /** Vira contrato: cadastra o cliente (se ainda não tem) e abre um contrato novo já preenchido. */
  const toContract = () => {
    if (!validate()) return;
    let clientId = l.clientId && clients.some((c) => c.id === l.clientId) ? l.clientId : undefined;
    if (!clientId) {
      const same = clients.find((c) => norm(c.name) === norm(l.name.trim()) || (l.phone && c.phone.replace(/\D/g, '') === l.phone.replace(/\D/g, '')));
      if (same) clientId = same.id;
      else {
        const c: Client = { id: newId(), kind: 'PF', name: l.name.trim(), doc: '', phone: l.phone, email: l.email ?? '', address: '', city: '', notes: l.notes, createdAt: todayISO() };
        save('clients', c); clientId = c.id;
      }
    }
    save('leads', build({ clientId }));
    const p = new URLSearchParams({ cliente: clientId, lead: l.id, titulo: `${l.eventType} ${l.name.trim()}` });
    if (l.eventDate) p.set('data', l.eventDate);
    navigate(`/contratos/novo?${p}`);
  };

  const quick = (days: number) => set('nextContact', plusDaysISO(days));

  return (
    <Modal open title={original ? l.name || 'Interessado' : 'Novo interessado'} onClose={onClose} size="wide">
      {err && <p className="mb-3 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <div className="grid content-start gap-3 sm:grid-cols-6">
          <div className="sm:col-span-4"><Field label="Nome"><Input value={l.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Ana e Pedro" autoFocus={!original} /></Field></div>
          <div className="sm:col-span-2"><Field label="Etapa"><Select value={l.stage} onChange={(e) => set('stage', e.target.value as LeadStage)} options={LEAD_STAGES} /></Field></div>
          {l.stage === 'Perdido' && <div className="sm:col-span-6"><Field label="Motivo da perda"><Select value={l.lostReason ?? ''} onChange={(e) => set('lostReason', e.target.value)} options={[{ value: '', label: 'Escolha…' }, ...LOST_REASONS]} /></Field></div>}
          <div className="sm:col-span-3"><Field label="WhatsApp / telefone"><Input value={l.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" /></Field></div>
          <div className="sm:col-span-3"><Field label="E-mail"><Input value={l.email ?? ''} onChange={(e) => set('email', e.target.value)} type="email" /></Field></div>
          <div className="sm:col-span-2"><Field label="Tipo de evento"><Select value={l.eventType} onChange={(e) => set('eventType', e.target.value)} options={EVENT_TYPES} /></Field></div>
          <div className="sm:col-span-2"><Field label="Data do evento"><Input type="date" value={l.eventDate ?? ''} onChange={(e) => set('eventDate', e.target.value || undefined)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Convidados"><NumberInput decimals={0} value={l.guests ?? 0} onValue={(n) => set('guests', n || undefined)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Valor da proposta"><NumberInput money value={l.value ?? 0} onValue={(n) => set('value', n || undefined)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Como conheceu"><Select value={l.source ?? ''} onChange={(e) => set('source', e.target.value || undefined)} options={[{ value: '', label: 'Não informado' }, ...LEAD_SOURCES, ...(l.source && !(LEAD_SOURCES as readonly string[]).includes(l.source) ? [l.source] : [])]} /></Field></div>
          <div className="sm:col-span-2"><Field label="Vendedor(a)"><Input value={l.seller ?? ''} onChange={(e) => set('seller', e.target.value)} /></Field></div>
          <div className="sm:col-span-6">
            <Field label="Próximo contato (retorno)" hint={<span className="flex gap-1">{[['Amanhã', 1], ['3 dias', 3], ['1 semana', 7], ['15 dias', 15]].map(([t, d]) => <button key={t} type="button" className="text-[11px] font-semibold text-primary" onClick={() => quick(d as number)}>{t}</button>)}</span>}>
              <Input type="date" value={l.nextContact ?? ''} onChange={(e) => set('nextContact', e.target.value || undefined)} />
            </Field>
          </div>
          <div className="sm:col-span-6"><Field label="Observações"><TextArea rows={3} value={l.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="O que o cliente procura, orçamento, preferências…" /></Field></div>
          {l.meId && <p className="text-xs text-muted sm:col-span-6">Veio do Me Eventos (orçamento nº {l.meId}). A sincronização atualiza os dados se o orçamento mudar lá; a etapa que você mudar aqui é mantida.</p>}
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {l.phone && <a className="btn-outline" href={whatsappLink(l.phone, `Olá ${l.name.trim().split(' ')[0] || ''}, tudo bem? Aqui é do Espaço Sunset.`)} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
            <button className="btn-outline" onClick={() => setVisit(visit ? null : { date: l.nextContact && l.nextContact >= todayISO() ? l.nextContact : plusDaysISO(1), start: '15:00' })}><CalendarPlus className="h-4 w-4" /> Agendar visita</button>
            {l.contractId ? <button className="btn-outline" onClick={() => navigate(`/contratos/${l.contractId}`)}><FileSignature className="h-4 w-4" /> Ver contrato</button>
              : <button className="btn-outline" onClick={toContract}><FileSignature className="h-4 w-4" /> Gerar contrato</button>}
            <button className="btn-outline" onClick={() => { if (!validate()) return; save('leads', build()); navigate(`/orcamentos/novo?lead=${l.id}`); }}><Calculator className="h-4 w-4" /> Fazer orçamento</button>
          </div>
          {visit && (
            <div className="flex flex-wrap items-end gap-2 rounded-lg bg-soft p-3">
              <Field label="Dia da visita"><Input type="date" value={visit.date} onChange={(e) => setVisit({ ...visit, date: e.target.value })} /></Field>
              <Field label="Horário"><Input type="time" value={visit.start} onChange={(e) => setVisit({ ...visit, start: e.target.value })} /></Field>
              <button className="btn-primary" disabled={!visit.date} onClick={scheduleVisit}>Agendar</button>
              <p className="w-full text-xs text-muted">Entra na Agenda e o interessado vai para "Visita agendada".</p>
            </div>
          )}

          {myQuotes.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Orçamentos</p>
              <ul className="divide-y divide-line rounded-md border border-line text-sm">
                {myQuotes.map((x) => (
                  <li key={x.id}><button className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-soft" onClick={() => navigate(`/orcamentos/${x.id}`)}>
                    <span>Nº {x.number} · {x.status}{x.validUntil && x.validUntil < todayISO() && (x.status === 'Enviado' || x.status === 'Rascunho') ? ' (vencido)' : ''}</span>
                    <span className="font-semibold">{brl(contractTotal(x))}</span>
                  </button></li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Histórico</p>
            <div className="flex gap-2">
              <TextArea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anotar contato: ligou, mandou proposta, pediu desconto…" className="flex-1" />
              <button className="btn-outline self-end" disabled={!note.trim()} onClick={addNote}>Anotar</button>
            </div>
            <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
              {(l.history ?? []).map((h) => (
                <li key={h.id} className="rounded-md border border-line p-2 text-sm">
                  <p className="text-[11px] text-muted">{whenBR(h.at)}{h.by ? ` · ${h.by}` : ''}</p>
                  <p className="whitespace-pre-wrap">{h.text}</p>
                </li>
              ))}
              {!(l.history ?? []).length && <li className="text-xs text-muted">Nenhuma anotação ainda.</li>}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {original && <button className="btn-ghost text-danger" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /> Excluir do funil</button>}
        <div className="ml-auto flex gap-2">
          <button className="btn-outline" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={submit}>Salvar</button>
        </div>
      </div>
      <Confirm open={del} title="Excluir do funil" confirmLabel="Excluir" message={<>Excluir <b>{l.name}</b> do funil? Logo depois aparece a opção <b>Desfazer</b>.</>}
        onCancel={() => setDel(false)} onConfirm={() => { setDel(false); onDelete(original ?? l); }} />
    </Modal>
  );
}
