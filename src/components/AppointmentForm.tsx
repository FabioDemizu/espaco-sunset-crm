import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { dateBR, todayISO } from '../lib/format';
import { APPOINTMENT_KINDS, type Appointment } from '../lib/types';
import { Field, Input, Select, TextArea, Toggle } from './ui';

export const newAppointment = (date = todayISO(), createdBy?: string): Appointment => ({
  id: newId(), title: '', kind: 'Visita', date, start: '09:00', end: '10:00', notes: '', createdBy,
});

/** Cadastro / edição de compromisso da agenda. */
export default function AppointmentForm({ initial, isNew, onDone }: { initial: Appointment; isNew: boolean; onDone: () => void }) {
  const { save, remove, clients, contracts } = useStore();
  const { user } = useAuth();
  const [a, setA] = useState<Appointment>({ ...initial, createdBy: initial.createdBy ?? user?.name });
  const [allDay, setAllDay] = useState(!initial.start);
  const [err, setErr] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const set = <K extends keyof Appointment>(k: K, v: Appointment[K]) => setA((p) => ({ ...p, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!a.title.trim()) return setErr('Preencha o título.');
    if (!a.date) return setErr('Preencha a data.');
    save('appointments', { ...a, title: a.title.trim(), start: allDay ? '' : a.start, end: allDay ? '' : a.end });
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-4"><Field label="Título"><Input value={a.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Visita ao espaço · casal Souza" autoFocus /></Field></div>
        <div className="sm:col-span-2"><Field label="Tipo"><Select value={a.kind} onChange={(e) => set('kind', e.target.value)} options={APPOINTMENT_KINDS} /></Field></div>
        <div className="sm:col-span-2"><Field label="Data"><Input type="date" value={a.date} onChange={(e) => set('date', e.target.value)} /></Field></div>
        {!allDay && (<>
          <div className="sm:col-span-1"><Field label="Início"><Input type="time" value={a.start} onChange={(e) => set('start', e.target.value)} /></Field></div>
          <div className="sm:col-span-1"><Field label="Fim"><Input type="time" value={a.end} onChange={(e) => set('end', e.target.value)} /></Field></div>
        </>)}
        <div className="flex items-end pb-2 sm:col-span-2"><Toggle checked={allDay} onChange={setAllDay} label="Dia inteiro (sem horário)" /></div>
        <div className="sm:col-span-3">
          <Field label="Cliente (opcional)">
            <Select value={a.clientId ?? ''} onChange={(e) => set('clientId', e.target.value || undefined)}
              options={[{ value: '', label: 'Nenhum' }, ...[...clients].sort((x, y) => x.name.localeCompare(y.name)).map((c) => ({ value: c.id, label: c.name }))]} />
          </Field>
        </div>
        <div className="sm:col-span-3">
          <Field label="Evento / contrato (opcional)">
            <Select value={a.contractId ?? ''} onChange={(e) => { const k = contracts.find((x) => x.id === e.target.value); setA((p) => ({ ...p, contractId: e.target.value || undefined, clientId: k?.clientId ?? p.clientId })); }}
              options={[{ value: '', label: 'Nenhum' }, ...[...contracts].sort((x, y) => y.number - x.number).map((k) => ({ value: k.id, label: `nº ${k.number} · ${k.title || k.eventType} · ${dateBR(k.eventDate)}` }))]} />
          </Field>
        </div>
        <div className="sm:col-span-3"><Field label="Responsável"><Input value={a.assignee ?? ''} onChange={(e) => set('assignee', e.target.value)} placeholder="Quem vai cuidar" /></Field></div>
        <div className="flex items-end pb-2 sm:col-span-3"><Toggle checked={!!a.done} onChange={(v) => set('done', v)} label="Concluído" /></div>
        <div className="sm:col-span-6"><Field label="Observações"><TextArea rows={3} value={a.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field></div>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!isNew && (confirmDel
          ? <span className="mr-auto flex items-center gap-2 text-sm">Apagar mesmo?
              <button type="button" className="btn h-8 bg-danger px-3 text-white" onClick={() => { remove('appointments', a.id); onDone(); }}>Apagar</button>
              <button type="button" className="btn-ghost h-8 px-2" onClick={() => setConfirmDel(false)}>Não</button></span>
          : <button type="button" className="btn-ghost mr-auto h-9 px-2 text-danger" onClick={() => setConfirmDel(true)}><Trash2 className="h-4 w-4" /> Apagar</button>)}
        <button type="button" className="btn-outline" onClick={onDone}>Cancelar</button>
        <button type="submit" className="btn-primary">Salvar compromisso</button>
      </div>
    </form>
  );
}
