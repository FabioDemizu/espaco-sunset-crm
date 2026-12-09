import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, CalendarClock, CalendarDays, FileSignature, PartyPopper } from 'lucide-react';
import { contractTotal, useStore } from '../lib/store';
import { brl, dateBR, plusDaysISO, todayISO } from '../lib/format';
import { Badge, Card, Empty, PageHeader, Stat } from '../components/ui';

const daysUntil = (iso: string) => Math.round((new Date(`${iso}T12:00:00`).getTime() - new Date(`${todayISO()}T12:00:00`).getTime()) / 86400000);

export default function Dashboard() {
  const { contracts, receivables, payables, appointments, clientById, canFinance } = useStore();
  const t = todayISO();
  const ym = t.slice(0, 7);
  const active = contracts.filter((k) => k.status !== 'Cancelado');
  const upcoming = active.filter((k) => k.eventDate >= t && k.status !== 'Orçamento').sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const quotes = contracts.filter((k) => (k.status === 'Orçamento' || k.status === 'Enviado') && k.eventDate >= t);
  const soldMonth = active.filter((k) => (k.signedAt ?? '').startsWith(ym)).reduce((s, k) => s + contractTotal(k), 0);

  const sum = (xs: { amount: number }[]) => xs.reduce((s, r) => s + r.amount, 0);
  const recOpen = receivables.filter((r) => !r.paidAt);
  const payOpen = payables.filter((r) => !r.paidAt);
  const recOver = recOpen.filter((r) => r.due < t);
  const payOver = payOpen.filter((r) => r.due < t);
  const recMonth = recOpen.filter((r) => r.due.startsWith(ym));
  const payMonth = payOpen.filter((r) => r.due.startsWith(ym));
  const soon = [...recOpen.map((r) => ({ ...r, k: 'rec' as const })), ...payOpen.map((r) => ({ ...r, k: 'pay' as const }))]
    .filter((r) => r.due <= plusDaysISO(7)).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 12);

  const appts = appointments.filter((a) => !a.done && a.date >= t && a.date <= plusDaysISO(7))
    .sort((a, b) => (a.date + (a.start || '00')).localeCompare(b.date + (b.start || '00')));
  const lateAppts = appointments.filter((a) => !a.done && a.date < t);

  return (
    <>
      <PageHeader title="Painel" subtitle={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Eventos confirmados à frente" value={upcoming.length} icon={<PartyPopper className="h-6 w-6" />} tone="primary"
          hint={upcoming[0] ? `próximo em ${daysUntil(upcoming[0].eventDate)} dias` : undefined} />
        <Stat label="Orçamentos em aberto" value={quotes.length} icon={<FileSignature className="h-6 w-6" />} hint={brl(sum(quotes.map((k) => ({ amount: contractTotal(k) }))))} />
        {canFinance ? (<>
          <Stat label="A receber no mês" value={brl(sum(recMonth))} icon={<ArrowDownCircle className="h-6 w-6" />} tone="ok"
            hint={recOver.length ? <span className="text-danger">{brl(sum(recOver))} vencidos</span> : 'nada vencido'} />
          <Stat label="A pagar no mês" value={brl(sum(payMonth))} icon={<ArrowUpCircle className="h-6 w-6" />} tone="danger"
            hint={payOver.length ? <span className="text-danger">{brl(sum(payOver))} vencidos</span> : 'nada vencido'} />
        </>) : (
          <Stat label="Vendido no mês (assinados)" value={brl(soldMonth)} tone="ok" />
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card title="Próximos eventos" icon={<CalendarDays className="h-5 w-5 text-primary" />} className="xl:col-span-3"
          action={<Link to="/agenda" className="text-sm font-semibold text-primary">Ver agenda</Link>}>
          {upcoming.length ? (
            <ul className="divide-y divide-line">
              {upcoming.slice(0, 8).map((k) => {
                const d = new Date(`${k.eventDate}T12:00:00`);
                const n = daysUntil(k.eventDate);
                return (
                  <li key={k.id}>
                    <Link to={`/contratos/${k.id}`} className="flex items-center gap-4 py-3 hover:text-primary">
                      <div className="w-14 shrink-0 rounded-lg bg-soft py-1 text-center">
                        <p className="font-display text-xl font-bold leading-none">{d.getDate()}</p>
                        <p className="text-[11px] uppercase text-muted">{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{k.title || k.eventType}</p>
                        <p className="truncate text-sm text-muted">{clientById(k.clientId)?.name} · {k.startTime}{k.guests ? ` · ${k.guests} convidados` : ''}</p>
                      </div>
                      <span className="hidden text-xs text-muted sm:block">{n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`}</span>
                      <Badge status={k.status} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <Empty>Nenhum evento confirmado à frente.</Empty>}
        </Card>

        {canFinance ? (
          <Card title="Vencendo até 7 dias" icon={<AlertTriangle className="h-5 w-5 text-warn" />} className="xl:col-span-2">
            {soon.length ? (
              <ul className="divide-y divide-line text-sm">
                {soon.map((r) => (
                  <li key={r.id}>
                    <Link to={r.k === 'rec' ? '/contas-receber' : '/contas-pagar'} className="flex items-center gap-3 py-2.5 hover:bg-soft/50">
                      {r.k === 'rec' ? <ArrowDownCircle className="h-4 w-4 shrink-0 text-ok" /> : <ArrowUpCircle className="h-4 w-4 shrink-0 text-danger" />}
                      <span className="min-w-0 flex-1 truncate">{r.description}</span>
                      <span className={r.due < t ? 'font-semibold text-danger' : 'text-muted'}>{dateBR(r.due)}</span>
                      <span className="tabular w-24 text-right font-medium">{brl(r.amount)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <Empty>Nada vencendo nos próximos 7 dias.</Empty>}
          </Card>
        ) : (
          <Card title="Orçamentos para acompanhar" className="xl:col-span-2">
            {quotes.length ? (
              <ul className="divide-y divide-line text-sm">
                {quotes.slice(0, 10).map((k) => (
                  <li key={k.id}><Link to={`/contratos/${k.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                    <span className="flex-1 truncate">{k.title || clientById(k.clientId)?.name}</span><span className="text-muted">{dateBR(k.eventDate)}</span><Badge status={k.status} />
                  </Link></li>
                ))}
              </ul>
            ) : <Empty>Nenhum orçamento em aberto.</Empty>}
          </Card>
        )}
      </div>

      <Card title="Compromissos dos próximos 7 dias" icon={<CalendarClock className="h-5 w-5 text-accent" />} className="mt-4"
        action={<Link to="/agenda" className="text-sm font-semibold text-primary">Abrir agenda</Link>}>
        {lateAppts.length > 0 && <p className="mb-3 rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">{lateAppts.length} compromisso(s) de dias anteriores ainda não marcados como concluídos.</p>}
        {appts.length ? (
          <ul className="grid gap-x-6 divide-y divide-line text-sm md:grid-cols-2 md:divide-y-0">
            {appts.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2 md:border-b md:border-line">
                <span className={`w-20 shrink-0 text-xs ${a.date === t ? 'font-semibold text-primary' : 'text-muted'}`}>{a.date === t ? 'Hoje' : dateBR(a.date).slice(0, 5)} {a.start}</span>
                <span className="min-w-0 flex-1 truncate">{a.title}</span>
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-[#7a5414]">{a.kind}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Nenhum compromisso nos próximos 7 dias.</Empty>}
      </Card>
    </>
  );
}
