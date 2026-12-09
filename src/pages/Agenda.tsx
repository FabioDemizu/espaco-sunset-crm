import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Clock, FileSignature, MapPin, Plus, RefreshCw } from 'lucide-react';
import { useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { dateBR, todayISO } from '../lib/format';
import { fetchGoogleEvents, type GoogleFeed } from '../lib/google';
import type { ContractStatus, GoogleEvent } from '../lib/types';
import { Modal, PageHeader } from '../components/ui';

const DOT: Record<ContractStatus, string> = {
  'Orçamento': 'bg-muted/15 text-muted border-muted/30', Enviado: 'bg-info/10 text-info border-info/30', Assinado: 'bg-ok/10 text-ok border-ok/30',
  Realizado: 'bg-accent/10 text-accent border-accent/30', Cancelado: 'bg-danger/10 text-danger border-danger/30 line-through',
};
const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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

export default function Agenda() {
  const { contracts, clientById } = useStore();
  const { mode } = useAuth();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [showCanceled, setShowCanceled] = useState(false);
  const [showGoogle, setShowGoogle] = useState(true);
  const [feed, setFeed] = useState<GoogleFeed | null>(null);
  const [gErr, setGErr] = useState('');
  const [loadingG, setLoadingG] = useState(false);
  const [open, setOpen] = useState<GoogleEvent | null>(null);
  const t = todayISO();

  const start = new Date(cursor); start.setDate(1 - start.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const first = iso(days[0]), last = iso(days[41]);

  const loadGoogle = useCallback(async () => {
    if (mode !== 'supabase') return;
    setLoadingG(true);
    try { setFeed(await fetchGoogleEvents(first, last)); setGErr(''); }
    catch (e) { setGErr((e as Error).message); }
    finally { setLoadingG(false); }
  }, [first, last, mode]);
  useEffect(() => { loadGoogle(); }, [loadGoogle]);

  const calOf = (id: string) => feed?.calendars.find((c) => c.id === id);
  const converted = new Set(contracts.map((k) => k.googleUid).filter(Boolean));
  // Evento do Google que já virou contrato não aparece duas vezes: fica só o contrato.
  const gByDay = (d: string) => (showGoogle ? feed?.events ?? [] : []).filter((e) => e.date <= d && e.endDate >= d && !converted.has(e.uid));
  const byDay = (d: string) => contracts.filter((k) => k.eventDate === d && (showCanceled || k.status !== 'Cancelado')).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const move = (n: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));
  const monthEvents = contracts.filter((k) => k.eventDate.startsWith(iso(cursor).slice(0, 7)) && k.status !== 'Cancelado');

  return (
    <>
      <PageHeader title="Agenda de Eventos" subtitle={`${monthEvents.filter((k) => k.status === 'Assinado' || k.status === 'Realizado').length} confirmados e ${monthEvents.filter((k) => k.status === 'Orçamento' || k.status === 'Enviado').length} em negociação neste mês`}
        action={<button className="btn-primary" onClick={() => navigate('/contratos/novo')}><Plus className="h-4 w-4" /> Novo evento</button>} />
      <div className="card p-4">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button className="btn-outline h-9 px-2" onClick={() => move(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></button>
          <button className="btn-outline h-9 px-2" onClick={() => move(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></button>
          <h2 className="font-display text-xl font-semibold first-letter:uppercase">{cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
          <button className="btn-ghost h-9 text-xs" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Hoje</button>
          <div className="ml-auto flex flex-wrap items-center gap-4 text-xs text-muted">
            {!!feed?.calendars.length && (<>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={showGoogle} onChange={(e) => setShowGoogle(e.target.checked)} /> Mostrar Google Agenda</label>
              <button className="flex items-center gap-1 hover:text-fg" onClick={loadGoogle} disabled={loadingG} title="Buscar de novo no Google">
                <RefreshCw className={clsx('h-3.5 w-3.5', loadingG && 'animate-spin')} /> Atualizar
              </button>
            </>)}
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={showCanceled} onChange={(e) => setShowCanceled(e.target.checked)} /> Mostrar cancelados</label>
          </div>
        </div>
        {(gErr || !!feed?.errors.length) && (
          <p className="mb-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">
            Agenda do Google: {gErr || feed?.errors.map((x) => `${calOf(x.id)?.name ?? 'agenda'}: ${x.error}`).join(' · ')}
          </p>
        )}
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-line bg-line text-sm">
          {WEEK.map((w) => <div key={w} className="bg-soft px-2 py-1.5 text-center text-xs font-semibold text-muted">{w}</div>)}
          {days.map((d) => {
            const key = iso(d);
            const evs = byDay(key);
            const other = d.getMonth() !== cursor.getMonth();
            return (
              <div key={key} className={clsx('group min-h-[96px] bg-card p-1.5', other && 'bg-soft/40')}>
                <div className="mb-1 flex items-center justify-between">
                  <span className={clsx('flex h-6 w-6 items-center justify-center rounded-full text-xs', key === t ? 'bg-primary font-bold text-white' : other ? 'text-muted/60' : 'text-muted')}>{d.getDate()}</span>
                  {key >= t && <Link to={`/contratos/novo?data=${key}`} className="hidden text-muted hover:text-primary group-hover:block" aria-label={`Novo evento em ${key}`}><Plus className="h-3.5 w-3.5" /></Link>}
                </div>
                <div className="space-y-1">
                  {evs.map((k) => (
                    <Link key={k.id} to={`/contratos/${k.id}`} title={`${k.title || k.eventType} · ${clientById(k.clientId)?.name ?? ''} · ${k.status}`}
                      className={clsx('block truncate rounded border px-1.5 py-0.5 text-[11px] font-medium hover:brightness-95', DOT[k.status])}>
                      {k.startTime} {k.title || k.eventType}
                    </Link>
                  ))}
                  {gByDay(key).map((g) => {
                    const cal = calOf(g.calendarId);
                    return (
                      <button key={g.uid} onClick={() => setOpen(g)} title={`${g.title} · ${cal?.name ?? 'Google'}`}
                        className="block w-full truncate rounded border-l-[3px] bg-soft px-1.5 py-0.5 text-left text-[11px] text-fg/80 hover:bg-line/60"
                        style={{ borderLeftColor: cal?.color ?? '#4285F4' }}>
                        {!g.allDay && g.date === key && `${g.start} `}{g.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          {(Object.keys(DOT) as ContractStatus[]).map((s) => <span key={s} className={clsx('rounded border px-1.5 py-0.5', DOT[s])}>{s}</span>)}
          {feed?.calendars.map((c) => <span key={c.id} className="rounded border-l-[3px] bg-soft px-1.5 py-0.5" style={{ borderLeftColor: c.color }}>{c.name} (Google)</span>)}
        </div>
        {mode === 'supabase' && feed && !feed.calendars.length && (
          <p className="mt-3 text-xs text-muted">Dica: dá para mostrar aqui a agenda do Google. A Diretoria liga em <Link to="/configuracoes" className="font-semibold text-primary">Configurações → Agenda do Google</Link>.</p>
        )}
      </div>
      <Modal open={!!open} title={open?.title ?? ''} onClose={() => setOpen(null)}>
        {open && <GoogleEventView e={open} calName={calOf(open.calendarId)?.name ?? 'Google'} onClose={() => setOpen(null)} />}
      </Modal>
    </>
  );
}
