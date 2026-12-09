import { useEffect, useState } from 'react';
import { CalendarPlus, CheckCircle2, Trash2 } from 'lucide-react';
import { CALENDAR_COLORS, isGoogleIcsUrl, loadGoogleCalendars, saveGoogleCalendars, testGoogleUrl } from '../lib/google';
import { dateBR } from '../lib/format';
import { newId } from '../lib/store';
import type { GoogleCalendar } from '../lib/types';
import { Card, Field, Input } from './ui';

/** Configurações → agendas do Google que aparecem na tela Agenda. */
export default function GoogleCalendarsCard() {
  const [list, setList] = useState<GoogleCalendar[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { loadGoogleCalendars().then(setList).finally(() => setLoaded(true)); }, []);

  const set = (id: string, patch: Partial<GoogleCalendar>) => { setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c))); setMsg(null); };
  const add = () => setList((l) => [...l, { id: newId(), name: l.length ? `Agenda ${l.length + 1}` : 'Agenda do Google', color: CALENDAR_COLORS[l.length % CALENDAR_COLORS.length], url: '' }]);

  const test = async (c: GoogleCalendar) => {
    setTesting(c.id); setMsg(null);
    try {
      const r = await testGoogleUrl(c.url.trim());
      setMsg({ ok: true, text: `"${c.name}" funcionando: ${r.count} eventos encontrados${r.next ? `. Próximo: ${r.next.title} em ${dateBR(r.next.date)}` : ''}.` });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setTesting(''); }
  };

  const save = async () => {
    const bad = list.find((c) => !isGoogleIcsUrl(c.url));
    if (bad) return setMsg({ ok: false, text: `O endereço de "${bad.name}" não é o endereço secreto iCal do Google (começa com https://calendar.google.com/calendar/ical/ e termina com .ics).` });
    setBusy(true);
    try { await saveGoogleCalendars(list.map((c) => ({ ...c, name: c.name.trim() || 'Agenda', url: c.url.trim() }))); setMsg({ ok: true, text: 'Agendas salvas. Elas já aparecem na tela Agenda de Eventos.' }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    finally { setBusy(false); }
  };

  return (
    <Card title="Agenda do Google" className="xl:col-span-3"
      action={<button className="btn-primary h-9" disabled={busy || !loaded} onClick={save}>{busy ? 'Salvando…' : 'Salvar agendas'}</button>}>
      <p className="mb-4 text-sm text-muted">
        Os eventos dessas agendas aparecem na tela <b className="text-fg">Agenda de Eventos</b> (só leitura: o CRM não altera nada no Google).
        Onde achar o endereço: no Google Agenda pelo computador, <b className="text-fg">⚙ Configurações → clique na agenda (à esquerda) → Integrar agenda →
        Endereço secreto no formato iCal</b>. Não compartilhe esse endereço: quem tiver ele vê a agenda.
      </p>
      <div className="space-y-3">
        {list.map((c) => (
          <div key={c.id} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-[auto_1fr_2fr_auto] sm:items-end">
            <Field label="Cor">
              <input type="color" value={c.color} onChange={(e) => set(c.id, { color: e.target.value })} className="h-10 w-12 cursor-pointer rounded-md border border-line bg-card p-1" aria-label="Cor da agenda" />
            </Field>
            <Field label="Nome"><Input value={c.name} onChange={(e) => set(c.id, { name: e.target.value })} /></Field>
            <Field label="Endereço secreto no formato iCal">
              <Input value={c.url} onChange={(e) => set(c.id, { url: e.target.value })} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" className="font-mono text-xs" />
            </Field>
            <div className="flex gap-1">
              <button className="btn-outline" disabled={!isGoogleIcsUrl(c.url) || testing === c.id} onClick={() => test(c)}>
                <CheckCircle2 className="h-4 w-4" /> {testing === c.id ? 'Testando…' : 'Testar'}
              </button>
              <button className="btn-ghost px-2 text-danger" onClick={() => { setList((l) => l.filter((x) => x.id !== c.id)); setMsg(null); }} aria-label="Remover agenda"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
        {loaded && !list.length && <p className="text-sm text-muted">Nenhuma agenda ligada ainda.</p>}
      </div>
      <button className="btn-ghost mt-3 h-9 px-2 text-sm text-primary" onClick={add}><CalendarPlus className="h-4 w-4" /> Adicionar agenda do Google</button>
      {msg && <p className={`mt-3 rounded-md px-3 py-2 text-sm ${msg.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'}`} role="status">{msg.text}</p>}
    </Card>
  );
}
