import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useStore } from '../lib/store';
import { todayISO } from '../lib/format';
import type { ContractStatus } from '../lib/types';
import { PageHeader } from '../components/ui';

const DOT: Record<ContractStatus, string> = {
  'Orçamento': 'bg-muted/15 text-muted border-muted/30', Enviado: 'bg-info/10 text-info border-info/30', Assinado: 'bg-ok/10 text-ok border-ok/30',
  Realizado: 'bg-accent/10 text-accent border-accent/30', Cancelado: 'bg-danger/10 text-danger border-danger/30 line-through',
};
const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function Agenda() {
  const { contracts, clientById } = useStore();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [showCanceled, setShowCanceled] = useState(false);
  const t = todayISO();

  const start = new Date(cursor); start.setDate(1 - start.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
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
          <label className="ml-auto flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" className="accent-primary" checked={showCanceled} onChange={(e) => setShowCanceled(e.target.checked)} /> Mostrar cancelados
          </label>
        </div>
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
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          {(Object.keys(DOT) as ContractStatus[]).map((s) => <span key={s} className={clsx('rounded border px-1.5 py-0.5', DOT[s])}>{s}</span>)}
        </div>
      </div>
    </>
  );
}
