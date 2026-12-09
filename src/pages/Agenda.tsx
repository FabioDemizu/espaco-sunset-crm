import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowDownCircle, ArrowUpCircle, CalendarClock, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileSignature, List, MapPin, Pencil, Plus, RefreshCw, User,
} from 'lucide-react';
import { contractTotal, dueStatus, newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, dateBR, todayISO } from '../lib/format';
import { fetchGoogleEvents, type GoogleFeed } from '../lib/google';
import type { Appointment, Contract, ContractStatus, GoogleEvent } from '../lib/types';
import { Badge, Modal, PageHeader } from '../components/ui';
import AppointmentForm, { newAppointment } from '../components/AppointmentForm';
import { EntryForm, PayModal, type Entry, type Kind } from './Contas';

const DOT: Record<ContractStatus, string> = {
  'Orçamento': 'bg-muted/15 text-muted border-muted/30', Enviado: 'bg-info/10 text-info border-info/30', Assinado: 'bg-ok/10 text-ok border-ok/30',
  Realizado: 'bg-accent/10 text-accent border-accent/30', Cancelado: 'bg-danger/10 text-danger border-danger/30 line-through',
};
const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const weekday = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

type Layer = 'eventos' | 'compromissos' | 'receber' | 'pagar' | 'google';
const LAYERS_KEY = 'sunset-crm:agenda-camadas';
const LAYER_LABEL: Record<Layer, string> = { eventos: 'Eventos', compromissos: 'Compromissos', receber: 'A receber', pagar: 'A pagar', google: 'Google Agenda' };

type Dialog =
  | { type: 'add'; date: string }
  | { type: 'google'; e: GoogleEvent }
  | { type: 'appt'; a: Appointment; isNew: boolean }
  | { type: 'contas'; date: string; kind: Kind }
  | { type: 'entry'; kind: Kind; entry: Entry; isNew: boolean }
  | { type: 'pay'; kind: Kind; entry: Entry };

/** Evento do Google: detalhes e botão para virar contrato. */
function GoogleEventView({ e, calName, onClose }: { e: GoogleEvent; calName: string; onClose: () => void }) {
  const { contracts } = useStore();
  const navigate = useNavigate();
  const linked = contracts.find((k) => k.googleUid === e.uid);
  const toContract = () => {
    const p = new URLSearchParams({ data: e.date, titulo: e.title, google: e.uid });
    if (!e.allDay) { p.set('inicio', e.start); if (e.end) p.set('fim', e.end); }
    const notes = [e.location && `Local: ${e.location}`, e.description].filter(Boolean).join('\n');
    if (notes) p.set('obs', notes.slice(0, 1500));
    navigate(`/contratos/novo?${p}`);
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{calName} · Google Agenda</p>
      <p className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted" />
        {dateBR(e.date)}{e.endDate !== e.date ? ` até ${dateBR(e.endDate)}` : ''}{e.allDay ? ' · dia inteiro' : ` · ${e.start}${e.end ? ` às ${e.end}` : ''}`}</p>
      {e.location && <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-muted" /> {e.location}</p>}
      {e.description && <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md bg-soft p-3 text-xs">{e.description}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button className="btn-outline" onClick={onClose}>Fechar</button>
        {linked
          ? <Link className="btn-primary" to={`/contratos/${linked.id}`}><FileSignature className="h-4 w-4" /> Ver contrato nº {linked.number}</Link>
          : <button className="btn-primary" onClick={toContract}><FileSignature className="h-4 w-4" /> Transformar em contrato</button>}
      </div>
    </div>
  );
}

/** Contas a pagar ou a receber que vencem num dia, com baixa rápida. */
function DayAccounts({ date, kind, onPay, onEdit, onNew }: { date: string; kind: Kind; onPay: (e: Entry) => void; onEdit: (e: Entry) => void; onNew: () => void }) {
  const store = useStore();
  const list = ((kind === 'receber' ? store.receivables : store.payables) as Entry[]).filter((r) => r.due === date);
  const who = (r: Entry) => kind === 'receber' ? store.clientById(r.clientId)?.name : store.supplierById(r.supplierId)?.name ?? r.payee;
  const paidWord = kind === 'receber' ? 'Recebido' : 'Pago';
  return (
    <div className="space-y-3">
      {!list.length && <p className="text-sm text-muted">Nenhuma conta neste dia.</p>}
      <ul className="divide-y divide-line text-sm">
        {list.map((r) => {
          const st = dueStatus(r);
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5">
              <div className="min-w-0 flex-1">
                <p className={clsx('font-medium', r.paidAt && 'text-muted line-through')}>{r.description}</p>
                <p className="text-xs text-muted">{[who(r), r.category].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="tabular font-semibold">{brl(r.amount)}</span>
              <Badge status={st === 'Pago' ? paidWord : st} />
              {!r.paidAt && <button className="btn-outline h-8 px-2.5 text-xs text-ok" onClick={() => onPay(r)}><CheckCircle2 className="h-3.5 w-3.5" /> {kind === 'receber' ? 'Receber' : 'Pagar'}</button>}
              <button className="btn-ghost h-8 px-2" onClick={() => onEdit(r)} aria-label="Editar"><Pencil className="h-3.5 w-3.5" /></button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap justify-between gap-2">
        <button className="btn-ghost h-9 px-2 text-sm text-primary" onClick={onNew}><Plus className="h-4 w-4" /> Nova conta neste dia</button>
        <Link to={kind === 'receber' ? '/contas-receber' : '/contas-pagar'} className="btn-outline h-9">Abrir {kind === 'receber' ? 'Contas a Receber' : 'Contas a Pagar'}</Link>
      </div>
    </div>
  );
}

export default function Agenda() {
  const { contracts, appointments, receivables, payables, clientById, canFinance } = useStore();
  const { mode, user } = useAuth();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [view, setView] = useState<'mes' | 'lista'>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'lista' : 'mes'));
  const [layers, setLayers] = useState<Layer[]>(() => {
    try { const s = JSON.parse(localStorage.getItem(LAYERS_KEY) ?? 'null'); if (Array.isArray(s)) return s; } catch { /* padrão */ }
    return ['eventos', 'compromissos', 'receber', 'pagar', 'google'];
  });
  const [showCanceled, setShowCanceled] = useState(false);
  const [feed, setFeed] = useState<GoogleFeed | null>(null);
  const [gErr, setGErr] = useState('');
  const [loadingG, setLoadingG] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const t = todayISO();
  const on = (l: Layer) => layers.includes(l) && (canFinance || (l !== 'receber' && l !== 'pagar'));
  const toggle = (l: Layer) => setLayers((cur) => {
    const next = cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l];
    try { localStorage.setItem(LAYERS_KEY, JSON.stringify(next)); } catch { /* */ }
    return next;
  });

  const start = new Date(cursor); start.setDate(1 - start.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const first = iso(days[0]), last = iso(days[41]);
  const ym = iso(cursor).slice(0, 7);

  const loadGoogle = useCallback(async () => {
    if (mode !== 'supabase') return;
    setLoadingG(true);
    try { setFeed(await fetchGoogleEvents(first, last)); setGErr(''); }
    catch (e) { setGErr((e as Error).message); }
    finally { setLoadingG(false); }
  }, [first, last, mode]);
  useEffect(() => { loadGoogle(); }, [loadGoogle]);

  const calOf = (id: string) => feed?.calendars.find((c) => c.id === id);
  const converted = useMemo(() => new Set(contracts.map((k) => k.googleUid).filter(Boolean)), [contracts]);

  const dayData = (d: string) => {
    const evs = on('eventos') ? contracts.filter((k) => k.eventDate === d && (showCanceled || k.status !== 'Cancelado')).sort((a, b) => a.startTime.localeCompare(b.startTime)) : [];
    const appts = on('compromissos') ? appointments.filter((a) => a.date === d).sort((a, b) => (a.start || '00').localeCompare(b.start || '00')) : [];
    // Evento do Google que já virou contrato não aparece duas vezes: fica só o contrato.
    const gs = on('google') ? (feed?.events ?? []).filter((e) => e.date <= d && e.endDate >= d && !converted.has(e.uid)) : [];
    const rec = on('receber') ? receivables.filter((r) => r.due === d) : [];
    const pay = on('pagar') ? payables.filter((r) => r.due === d) : [];
    return { evs, appts, gs, rec, pay, count: evs.length + appts.length + gs.length + rec.length + pay.length };
  };

  const move = (n: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));
  const monthEvents = contracts.filter((k) => k.eventDate.startsWith(ym) && k.status !== 'Cancelado');
  const monthAppts = appointments.filter((a) => a.date.startsWith(ym) && !a.done);
  const newEntry = (kind: Kind, date: string) => ({ id: newId(), description: '', due: date, amount: 0, category: kind === 'pagar' ? 'Outros' : '' } as Entry);

  /* ---------- peças de cada item no calendário ---------- */
  const eventChip = (k: Contract) => (
    <Link key={k.id} to={`/contratos/${k.id}`} title={`${k.title || k.eventType} · ${clientById(k.clientId)?.name ?? ''} · ${k.status}`}
      className={clsx('block truncate rounded border px-1.5 py-0.5 text-[11px] font-medium hover:brightness-95', DOT[k.status])}>
      {k.startTime} {k.title || k.eventType}
    </Link>
  );
  const apptChip = (a: Appointment) => (
    <button key={a.id} onClick={() => setDialog({ type: 'appt', a, isNew: false })} title={`${a.kind}: ${a.title}${a.assignee ? ` · ${a.assignee}` : ''}`}
      className={clsx('flex w-full items-center gap-1 truncate rounded bg-accent/10 px-1.5 py-0.5 text-left text-[11px] text-[#7a5414] hover:bg-accent/20', a.done && 'line-through opacity-60')}>
      <CalendarClock className="h-3 w-3 shrink-0" /><span className="truncate">{a.start && `${a.start} `}{a.title}</span>
    </button>
  );
  const googleChip = (g: GoogleEvent, d: string) => {
    const cal = calOf(g.calendarId);
    return (
      <button key={g.uid} onClick={() => setDialog({ type: 'google', e: g })} title={`${g.title} · ${cal?.name ?? 'Google'}`}
        className="block w-full truncate rounded border-l-[3px] bg-soft px-1.5 py-0.5 text-left text-[11px] text-fg/80 hover:bg-line/60"
        style={{ borderLeftColor: cal?.color ?? '#4285F4' }}>
        {!g.allDay && g.date === d && `${g.start} `}{g.title}
      </button>
    );
  };
  const moneyChip = (kind: Kind, list: { amount: number; paidAt?: string }[], d: string) => {
    const open = list.filter((r) => !r.paidAt);
    const late = open.length > 0 && d < t;
    const Icon = kind === 'receber' ? ArrowDownCircle : ArrowUpCircle;
    return (
      <button key={kind} onClick={() => setDialog({ type: 'contas', date: d, kind })}
        className={clsx('flex w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium',
          !open.length ? 'bg-soft text-muted' : late ? 'bg-danger/10 text-danger' : kind === 'receber' ? 'bg-ok/10 text-ok' : 'bg-danger/5 text-danger/80')}
        title={`${kind === 'receber' ? 'A receber' : 'A pagar'}: ${list.length} conta(s)`}>
        <Icon className="h-3 w-3 shrink-0" />
        <span className="truncate">{open.length ? `${brl(open.reduce((s, r) => s + r.amount, 0))}${open.length > 1 ? ` (${open.length})` : ''}` : `${kind === 'receber' ? 'recebido' : 'pago'} ✓`}</span>
      </button>
    );
  };

  const listDays = days.map(iso).filter((d) => d.startsWith(ym) && dayData(d).count > 0);

  return (
    <>
      <PageHeader title="Agenda" subtitle={`${monthEvents.filter((k) => k.status === 'Assinado' || k.status === 'Realizado').length} eventos confirmados, ${monthEvents.filter((k) => k.status === 'Orçamento' || k.status === 'Enviado').length} em negociação e ${monthAppts.length} compromissos pendentes neste mês`}
        action={<div className="flex gap-2">
          <button className="btn-outline" onClick={() => setDialog({ type: 'appt', a: newAppointment(t, user?.name), isNew: true })}><CalendarClock className="h-4 w-4" /> Compromisso</button>
          <button className="btn-primary" onClick={() => navigate('/contratos/novo')}><Plus className="h-4 w-4" /> Evento</button>
        </div>} />
      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button className="btn-outline h-9 px-2" onClick={() => move(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
          <button className="btn-outline h-9 px-2" onClick={() => move(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
          <h2 className="font-display text-xl font-semibold first-letter:uppercase">{cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
          <button className="btn-ghost h-9 text-xs" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hoje</button>
          <div className="ml-auto flex rounded-md border border-line p-0.5">
            <button className={clsx('flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium', view === 'mes' ? 'bg-soft text-fg' : 'text-muted')} onClick={() => setView('mes')}><CalendarDays className="h-3.5 w-3.5" /> Mês</button>
            <button className={clsx('flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium', view === 'lista' ? 'bg-soft text-fg' : 'text-muted')} onClick={() => setView('lista')}><List className="h-3.5 w-3.5" /> Lista</button>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          {(['eventos', 'compromissos', 'receber', 'pagar', 'google'] as Layer[])
            .filter((l) => (l !== 'receber' && l !== 'pagar') || canFinance)
            .filter((l) => l !== 'google' || !!feed?.calendars.length)
            .map((l) => (
              <button key={l} onClick={() => toggle(l)} aria-pressed={on(l)}
                className={clsx('rounded-full border px-3 py-1 font-medium transition', on(l) ? 'border-primary/40 bg-primary/10 text-primary' : 'border-line text-muted hover:bg-soft')}>
                {on(l) ? '✓ ' : ''}{LAYER_LABEL[l]}
              </button>
            ))}
          <label className="ml-2 flex items-center gap-1.5 text-muted"><input type="checkbox" className="accent-primary" checked={showCanceled} onChange={(e) => setShowCanceled(e.target.checked)} /> Cancelados</label>
          {!!feed?.calendars.length && (
            <button className="ml-auto flex items-center gap-1 text-muted hover:text-fg" onClick={loadGoogle} disabled={loadingG} title="Buscar de novo no Google">
              <RefreshCw className={clsx('h-3.5 w-3.5', loadingG && 'animate-spin')} /> Atualizar Google
            </button>
          )}
        </div>

        {(gErr || !!feed?.errors.length) && (
          <p className="mb-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">
            Agenda do Google: {gErr || feed?.errors.map((x) => `${calOf(x.id)?.name ?? 'agenda'}: ${x.error}`).join(' · ')}
          </p>
        )}

        {view === 'mes' ? (
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
            {WEEK.map((w) => <div key={w} className="bg-soft px-2 py-1.5 text-center text-xs font-semibold text-muted">{w}</div>)}
            {days.map((dt) => {
              const key = iso(dt);
              const dd = dayData(key);
              const other = dt.getMonth() !== cursor.getMonth();
              return (
                <div key={key} className={clsx('group min-h-[104px] bg-card p-1.5', other && 'bg-soft/40')}>
                  <div className="mb-1 flex items-center justify-between">
                    <span className={clsx('flex h-6 w-6 items-center justify-center rounded-full text-xs', key === t ? 'bg-primary font-bold text-white' : other ? 'text-muted/60' : 'text-muted')}>{dt.getDate()}</span>
                    <button onClick={() => setDialog({ type: 'add', date: key })} className="rounded p-0.5 text-muted opacity-0 hover:bg-soft hover:text-primary focus:opacity-100 group-hover:opacity-100" aria-label={`Adicionar em ${dateBR(key)}`}>
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-[140px] space-y-1 overflow-y-auto">
                    {dd.evs.map(eventChip)}
                    {dd.appts.map(apptChip)}
                    {dd.gs.map((g) => googleChip(g, key))}
                    {dd.rec.length > 0 && moneyChip('receber', dd.rec, key)}
                    {dd.pay.length > 0 && moneyChip('pagar', dd.pay, key)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-line">
            {listDays.length ? listDays.map((d) => {
              const dd = dayData(d);
              return (
                <section key={d} className="py-3">
                  <header className="mb-2 flex items-center gap-2">
                    <h3 className={clsx('text-sm font-semibold first-letter:uppercase', d === t && 'text-primary')}>{weekday(d)}{d === t && ' · hoje'}</h3>
                    <button onClick={() => setDialog({ type: 'add', date: d })} className="ml-auto rounded p-1 text-muted hover:bg-soft hover:text-primary" aria-label={`Adicionar em ${dateBR(d)}`}><Plus className="h-4 w-4" /></button>
                  </header>
                  <ul className="space-y-1.5 text-sm">
                    {dd.evs.map((k) => (
                      <li key={k.id}><Link to={`/contratos/${k.id}`} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-soft">
                        <span className="w-12 text-xs text-muted">{k.startTime}</span><FileSignature className="h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1 truncate font-medium">{k.title || k.eventType}<span className="ml-2 font-normal text-muted">{clientById(k.clientId)?.name}</span></span>
                        <span className="tabular hidden text-xs text-muted sm:block">{brl(contractTotal(k))}</span><Badge status={k.status} />
                      </Link></li>
                    ))}
                    {dd.appts.map((a) => (
                      <li key={a.id}><button onClick={() => setDialog({ type: 'appt', a, isNew: false })} className={clsx('flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-soft', a.done && 'opacity-60')}>
                        <span className="w-12 text-xs text-muted">{a.start || 'dia'}</span><CalendarClock className="h-4 w-4 shrink-0 text-accent" />
                        <span className={clsx('min-w-0 flex-1 truncate', a.done && 'line-through')}>{a.title}</span>
                        {a.assignee && <span className="hidden items-center gap-1 text-xs text-muted sm:flex"><User className="h-3 w-3" />{a.assignee}</span>}
                        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-[#7a5414]">{a.done ? 'Concluído' : a.kind}</span>
                      </button></li>
                    ))}
                    {dd.gs.map((g) => (
                      <li key={g.uid}><button onClick={() => setDialog({ type: 'google', e: g })} className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-soft">
                        <span className="w-12 text-xs text-muted">{g.allDay ? 'dia' : g.start}</span>
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: calOf(g.calendarId)?.color ?? '#4285F4' }} />
                        <span className="min-w-0 flex-1 truncate">{g.title}</span><span className="text-xs text-muted">{calOf(g.calendarId)?.name}</span>
                      </button></li>
                    ))}
                    {(['receber', 'pagar'] as Kind[]).flatMap((kind) => (kind === 'receber' ? dd.rec : dd.pay).map((r) => (
                      <li key={r.id}><button onClick={() => setDialog({ type: 'contas', date: d, kind })} className={clsx('flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-soft', r.paidAt && 'opacity-60')}>
                        <span className="w-12 text-xs text-muted">venc.</span>
                        {kind === 'receber' ? <ArrowDownCircle className="h-4 w-4 shrink-0 text-ok" /> : <ArrowUpCircle className="h-4 w-4 shrink-0 text-danger" />}
                        <span className={clsx('min-w-0 flex-1 truncate', r.paidAt && 'line-through')}>{r.description}</span>
                        <span className="tabular text-xs font-semibold">{brl(r.amount)}</span>
                        <Badge status={dueStatus(r) === 'Pago' ? (kind === 'receber' ? 'Recebido' : 'Pago') : dueStatus(r)} />
                      </button></li>
                    )))}
                  </ul>
                </section>
              );
            }) : <p className="py-10 text-center text-sm text-muted">Nada na agenda neste mês com os filtros escolhidos.</p>}
          </div>
        )}

        {view === 'mes' && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {(Object.keys(DOT) as ContractStatus[]).map((s) => <span key={s} className={clsx('rounded border px-1.5 py-0.5', DOT[s])}>{s}</span>)}
            <span className="flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 text-[#7a5414]"><CalendarClock className="h-3 w-3" /> Compromisso</span>
            {canFinance && <span className="flex items-center gap-1 rounded bg-ok/10 px-1.5 py-0.5 text-ok"><ArrowDownCircle className="h-3 w-3" /> A receber</span>}
            {canFinance && <span className="flex items-center gap-1 rounded bg-danger/5 px-1.5 py-0.5 text-danger/80"><ArrowUpCircle className="h-3 w-3" /> A pagar</span>}
            {feed?.calendars.map((c) => <span key={c.id} className="rounded border-l-[3px] bg-soft px-1.5 py-0.5" style={{ borderLeftColor: c.color }}>{c.name} (Google)</span>)}
          </div>
        )}
        {mode === 'supabase' && feed && !feed.calendars.length && (
          <p className="mt-3 text-xs text-muted">Dica: dá para mostrar aqui a agenda do Google. A Diretoria liga em <Link to="/configuracoes" className="font-semibold text-primary">Configurações → Agenda do Google</Link>.</p>
        )}
      </div>

      <Modal open={dialog?.type === 'add'} title={dialog?.type === 'add' ? `Adicionar em ${dateBR(dialog.date)}` : ''} onClose={() => setDialog(null)}>
        {dialog?.type === 'add' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <button className="btn-outline h-auto justify-start py-3" onClick={() => setDialog({ type: 'appt', a: newAppointment(dialog.date, user?.name), isNew: true })}>
              <CalendarClock className="h-5 w-5 text-accent" /><span className="text-left">Compromisso<span className="block text-xs font-normal text-muted">Visita, degustação, reunião, lembrete…</span></span>
            </button>
            <button className="btn-outline h-auto justify-start py-3" onClick={() => navigate(`/contratos/novo?data=${dialog.date}`)}>
              <FileSignature className="h-5 w-5 text-primary" /><span className="text-left">Evento / contrato<span className="block text-xs font-normal text-muted">Orçamento ou contrato de festa</span></span>
            </button>
            {canFinance && (<>
              <button className="btn-outline h-auto justify-start py-3" onClick={() => setDialog({ type: 'entry', kind: 'pagar', isNew: true, entry: newEntry('pagar', dialog.date) })}>
                <ArrowUpCircle className="h-5 w-5 text-danger" /><span className="text-left">Conta a pagar<span className="block text-xs font-normal text-muted">Vence neste dia</span></span>
              </button>
              <button className="btn-outline h-auto justify-start py-3" onClick={() => setDialog({ type: 'entry', kind: 'receber', isNew: true, entry: newEntry('receber', dialog.date) })}>
                <ArrowDownCircle className="h-5 w-5 text-ok" /><span className="text-left">Conta a receber<span className="block text-xs font-normal text-muted">Vence neste dia</span></span>
              </button>
            </>)}
          </div>
        )}
      </Modal>
      <Modal open={dialog?.type === 'google'} title={dialog?.type === 'google' ? dialog.e.title : ''} onClose={() => setDialog(null)}>
        {dialog?.type === 'google' && <GoogleEventView e={dialog.e} calName={calOf(dialog.e.calendarId)?.name ?? 'Google'} onClose={() => setDialog(null)} />}
      </Modal>
      <Modal open={dialog?.type === 'appt'} size="wide" title={dialog?.type === 'appt' && dialog.isNew ? 'Novo compromisso' : 'Compromisso'} onClose={() => setDialog(null)}>
        {dialog?.type === 'appt' && <AppointmentForm key={dialog.a.id} initial={dialog.a} isNew={dialog.isNew} onDone={() => setDialog(null)} />}
      </Modal>
      <Modal open={dialog?.type === 'contas'} title={dialog?.type === 'contas' ? `${dialog.kind === 'receber' ? 'A receber' : 'A pagar'} em ${dateBR(dialog.date)}` : ''} onClose={() => setDialog(null)}>
        {dialog?.type === 'contas' && (
          <DayAccounts date={dialog.date} kind={dialog.kind}
            onPay={(entry) => setDialog({ type: 'pay', kind: dialog.kind, entry })}
            onEdit={(entry) => setDialog({ type: 'entry', kind: dialog.kind, entry, isNew: false })}
            onNew={() => setDialog({ type: 'entry', kind: dialog.kind, isNew: true, entry: newEntry(dialog.kind, dialog.date) })} />
        )}
      </Modal>
      <Modal open={dialog?.type === 'entry'} size="wide" title={dialog?.type === 'entry' ? `${dialog.isNew ? 'Nova conta' : 'Editar conta'} ${dialog.kind === 'receber' ? 'a receber' : 'a pagar'}` : ''} onClose={() => setDialog(null)}>
        {dialog?.type === 'entry' && <EntryForm kind={dialog.kind} initial={dialog.entry} isNew={dialog.isNew} onDone={() => setDialog(null)} />}
      </Modal>
      <Modal open={dialog?.type === 'pay'} title={dialog?.type === 'pay' ? (dialog.kind === 'receber' ? 'Registrar recebimento' : 'Registrar pagamento') : ''} onClose={() => setDialog(null)}>
        {dialog?.type === 'pay' && <PayModal kind={dialog.kind} entry={dialog.entry} onDone={() => setDialog({ type: 'contas', date: dialog.entry.due, kind: dialog.kind })} />}
      </Modal>
    </>
  );
}
