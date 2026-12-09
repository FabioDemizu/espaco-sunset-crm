import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { CheckCircle2, Circle, FilePenLine, MessageSquare, Plus, Printer, Trash2 } from 'lucide-react';
import { newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { dateBR, plusDaysISO, todayISO } from '../lib/format';
import { DEFAULT_CHECKLIST } from '../lib/seed';
import type { Checklist as CK, ChecklistItem, Contract } from '../lib/types';
import { Card, Empty, Modal, PageHeader, Select, TextArea } from '../components/ui';

/** Id fixo por tarefa do modelo (o mesmo texto na mesma fase = o mesmo item). */
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

/** "# Fase" abre uma fase; cada linha seguinte é uma tarefa. */
function parseTemplate(text: string): ChecklistItem[] {
  let section = 'Geral';
  const out: ChecklistItem[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-*•]\s*/, '');
    if (!line) continue;
    if (line.startsWith('#')) { section = line.replace(/^#+\s*/, '') || 'Geral'; continue; }
    out.push({ id: `t-${hash(`${section}|${line}`)}`, section, text: line });
  }
  return out;
}

const stamp = () => { const d = new Date(); return `${todayISO()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const whenBR = (at?: string) => (at ? `${dateBR(at.slice(0, 10)).slice(0, 5)} ${at.slice(11, 16)}` : '');
const ckId = (contractId: string) => `ck-${contractId}`;

export default function Checklist() {
  const { contracts, checklists, clientById, company, save, saveCompany, role } = useStore();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [past, setPast] = useState(false);
  const [editTpl, setEditTpl] = useState(false);
  const today = todayISO();

  const template = useMemo(() => parseTemplate(company.checklistTemplate || DEFAULT_CHECKLIST), [company.checklistTemplate]);
  const byContract = useMemo(() => new Map(checklists.map((c) => [c.contractId, c])), [checklists]);
  const itemsOf = (k: Contract) => byContract.get(k.id)?.items ?? template;

  // Eventos: próximos (a partir de 2 dias atrás, para o pós-evento) ou anteriores.
  const events = useMemo(() => contracts
    .filter((k) => k.status !== 'Cancelado' && k.status !== 'Orçamento' && k.eventDate && (past ? k.eventDate < plusDaysISO(-2) : k.eventDate >= plusDaysISO(-2)))
    .sort((a, b) => (past ? b.eventDate.localeCompare(a.eventDate) : a.eventDate.localeCompare(b.eventDate))), [contracts, past]);

  const selId = params.get('evento') ?? events[0]?.id ?? '';
  const k = contracts.find((c) => c.id === selId);
  const select = (id: string) => setParams(id ? { evento: id } : {});

  return (
    <>
      <PageHeader title="Checklist de evento" subtitle="O que precisa estar pronto antes, durante e depois de cada evento"
        action={role === 'Diretoria' ? <button className="btn-outline" onClick={() => setEditTpl(true)}><FilePenLine className="h-4 w-4" /> Editar modelo</button> : undefined} />

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="self-start lg:sticky lg:top-4" title={past ? 'Eventos anteriores' : 'Próximos eventos'}
          action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => setPast((v) => !v)}>{past ? 'Ver próximos' : 'Ver anteriores'}</button>} bodyClass="p-0">
          {/* No celular: caixa de seleção. No computador: lista. */}
          <div className="p-3 lg:hidden">
            <Select value={selId} onChange={(e) => select(e.target.value)}
              options={[...(k && !events.includes(k) ? [k] : []), ...events].map((e) => ({ value: e.id, label: `${dateBR(e.eventDate)} · ${e.title || clientById(e.clientId)?.name || 'Evento'}` }))} />
          </div>
          <ul className="hidden max-h-[70vh] divide-y divide-line overflow-y-auto lg:block">
            {events.map((e) => {
              const items = itemsOf(e);
              const done = items.filter((i) => i.done).length;
              const soon = e.eventDate >= today && e.eventDate <= plusDaysISO(7);
              return (
                <li key={e.id}>
                  <button className={clsx('w-full px-4 py-3 text-left hover:bg-soft', e.id === selId && 'bg-soft')} onClick={() => select(e.id)}>
                    <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                      <span className="truncate">{e.title || clientById(e.clientId)?.name || 'Evento'}</span>
                      <span className={clsx('shrink-0 text-xs', done === items.length ? 'text-ok' : 'text-muted')}>{done}/{items.length}</span>
                    </p>
                    <p className={clsx('text-xs', soon ? 'font-semibold text-warn' : 'text-muted')}>{dateBR(e.eventDate)}{e.eventDate === today ? ' · hoje' : ''}{e.startTime ? ` · ${e.startTime}` : ''}</p>
                    <div className="mt-1.5 h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-ok" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
                  </button>
                </li>
              );
            })}
            {!events.length && <li className="p-4 text-sm text-muted">Nenhum evento {past ? 'anterior' : 'marcado'}. Os eventos vêm dos contratos assinados.</li>}
          </ul>
        </Card>

        {k ? <EventChecklist key={k.id} k={k} saved={byContract.get(k.id)} template={template} by={user?.name} onSave={(c) => save('checklists', c)} />
          : <Empty>Escolha um evento. Os eventos aparecem aqui a partir dos contratos (Enviado, Assinado ou Realizado).</Empty>}
      </div>

      {editTpl && <TemplateModal text={company.checklistTemplate || DEFAULT_CHECKLIST} onClose={() => setEditTpl(false)}
        onSave={async (t) => { await saveCompany({ ...company, checklistTemplate: t }); setEditTpl(false); }} />}
    </>
  );
}

function EventChecklist({ k, saved, template, by, onSave }: { k: Contract; saved?: CK; template: ChecklistItem[]; by?: string; onSave: (c: CK) => void }) {
  const { clientById } = useStore();
  const client = clientById(k.clientId);
  const items = saved?.items ?? template;
  const [adding, setAdding] = useState<Record<string, string>>({});
  const [noteFor, setNoteFor] = useState('');
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const sections = [...new Set(items.map((i) => i.section))];
  const done = items.filter((i) => i.done).length;
  // Tarefas que estão no modelo mas não neste checklist (modelo mudou depois): oferece trazer.
  const missing = saved ? template.filter((t) => !saved.items.some((i) => i.id === t.id)) : [];

  const commit = (next: ChecklistItem[], extra: Partial<CK> = {}) =>
    onSave({ id: ckId(k.id), contractId: k.id, createdAt: saved?.createdAt ?? todayISO(), notes: saved?.notes, ...saved, items: next, ...extra });

  const toggle = (it: ChecklistItem) => commit(items.map((i) => (i.id !== it.id ? i
    : i.done ? { ...i, done: false, doneBy: undefined, doneAt: undefined } : { ...i, done: true, doneBy: by, doneAt: stamp() })));
  const setNote = (id: string, note: string) => commit(items.map((i) => (i.id === id ? { ...i, note: note.trim() || undefined } : i)));
  const add = (section: string) => {
    const text = (adding[section] ?? '').trim();
    if (!text) return;
    const at = items.map((i) => i.section).lastIndexOf(section);
    const next = [...items]; next.splice(at + 1, 0, { id: newId(), section, text, extra: true });
    commit(next); setAdding((a) => ({ ...a, [section]: '' }));
  };
  const del = (id: string) => commit(items.filter((i) => i.id !== id));

  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Checklist · ${esc(k.title)}</title>
      <style>body{font:13px/1.45 system-ui,sans-serif;margin:28px;color:#111}h1{font-size:19px;margin:0}p.sub{color:#555;margin:2px 0 14px}
      h2{font-size:14px;margin:16px 0 4px;border-bottom:1px solid #ccc;padding-bottom:2px}li{list-style:none;margin:3px 0}span.b{display:inline-block;width:12px;height:12px;border:1.5px solid #333;margin-right:8px;vertical-align:-2px}
      small{color:#666}</style></head><body><h1>Checklist · ${esc(k.title || client?.name || 'Evento')}</h1>
      <p class="sub">${dateBR(k.eventDate)}${k.startTime ? ` · ${k.startTime}` : ''}${k.guests ? ` · ${k.guests} convidados` : ''}${client ? ` · ${esc(client.name)} ${esc(client.phone)}` : ''}</p>
      ${sections.map((s) => `<h2>${esc(s)}</h2><ul>${items.filter((i) => i.section === s).map((i) => `<li><span class="b">${i.done ? '✓' : ''}</span>${esc(i.text)}${i.done ? ` <small>(${esc(i.doneBy ?? '')} ${whenBR(i.doneAt)})</small>` : ''}${i.note ? `<br><small style="margin-left:22px">${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>`).join('')}
      ${notes ? `<h2>Observações</h2><p>${esc(notes).replace(/\n/g, '<br>')}</p>` : ''}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-semibold">{k.title || client?.name || 'Evento'}</h2>
            <p className="text-sm text-muted">{dateBR(k.eventDate)}{k.startTime ? ` · ${k.startTime}${k.endTime ? ` às ${k.endTime}` : ''}` : ''}{k.guests ? ` · ${k.guests} convidados` : ''}{client ? ` · ${client.name}${client.phone ? ` (${client.phone})` : ''}` : ''}</p>
            <Link to={`/contratos/${k.id}`} className="text-xs font-semibold text-primary">Abrir contrato nº {k.number}</Link>
          </div>
          <button className="btn-outline" onClick={print}><Printer className="h-4 w-4" /> Imprimir</button>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2.5 flex-1 rounded-full bg-line"><div className="h-2.5 rounded-full bg-ok transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
          <span className={clsx('text-sm font-semibold', done === items.length && items.length ? 'text-ok' : '')}>{done} de {items.length}</span>
        </div>
        {missing.length > 0 && (
          <p className="mt-3 rounded-md bg-soft px-3 py-2 text-xs">O modelo tem {missing.length} tarefa(s) que não estão neste evento.{' '}
            <button className="font-semibold text-primary" onClick={() => commit([...items, ...missing])}>Trazer para este checklist</button></p>
        )}
      </Card>

      {sections.map((s) => {
        const list = items.filter((i) => i.section === s);
        const d = list.filter((i) => i.done).length;
        return (
          <Card key={s} title={s} action={<span className={clsx('text-xs font-semibold', d === list.length ? 'text-ok' : 'text-muted')}>{d}/{list.length}</span>} bodyClass="p-0">
            <ul className="divide-y divide-line">
              {list.map((i) => (
                <li key={i.id} className="flex items-start gap-3 px-4 py-2.5">
                  <button className="mt-0.5 shrink-0" onClick={() => toggle(i)} aria-label={i.done ? 'Desmarcar' : 'Marcar como feito'}>
                    {i.done ? <CheckCircle2 className="h-5 w-5 text-ok" /> : <Circle className="h-5 w-5 text-muted" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button className={clsx('text-left text-sm', i.done && 'text-muted line-through')} onClick={() => toggle(i)}>{i.text}</button>
                    {i.done && <p className="text-[11px] text-ok">Feito{i.doneBy ? ` por ${i.doneBy}` : ''} · {whenBR(i.doneAt)}</p>}
                    {noteFor === i.id ? (
                      <input className="input mt-1 h-8 text-xs" autoFocus defaultValue={i.note ?? ''} placeholder="Observação (Enter para salvar)"
                        onKeyDown={(e) => { if (e.key === 'Enter') { setNote(i.id, e.currentTarget.value); setNoteFor(''); } if (e.key === 'Escape') setNoteFor(''); }}
                        onBlur={(e) => { setNote(i.id, e.target.value); setNoteFor(''); }} />
                    ) : i.note ? <p className="text-xs text-muted">{i.note}</p> : null}
                  </div>
                  <button className="btn-ghost h-7 px-1.5 text-muted" onClick={() => setNoteFor(noteFor === i.id ? '' : i.id)} aria-label="Observação"><MessageSquare className="h-3.5 w-3.5" /></button>
                  {i.extra && <button className="btn-ghost h-7 px-1.5 text-danger" onClick={() => del(i.id)} aria-label="Tirar item"><Trash2 className="h-3.5 w-3.5" /></button>}
                </li>
              ))}
              <li className="flex gap-2 px-4 py-2">
                <input className="input h-8 flex-1 text-sm" placeholder="Acrescentar tarefa só neste evento…" value={adding[s] ?? ''}
                  onChange={(e) => setAdding((a) => ({ ...a, [s]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && add(s)} />
                <button className="btn-outline h-8 px-2" disabled={!(adding[s] ?? '').trim()} onClick={() => add(s)} aria-label="Acrescentar"><Plus className="h-4 w-4" /></button>
              </li>
            </ul>
          </Card>
        );
      })}

      <Card title="Observações do evento">
        <TextArea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (saved?.notes ?? '') && commit(items, { notes: notes.trim() || undefined })}
          placeholder="Ex.: fornecedor de som chega às 14h; cliente pediu para deixar o portão aberto…" />
      </Card>
    </div>
  );
}

function TemplateModal({ text, onClose, onSave }: { text: string; onClose: () => void; onSave: (t: string) => Promise<void> }) {
  const [t, setT] = useState(text);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const count = parseTemplate(t).length;
  return (
    <Modal open title="Modelo do checklist" onClose={onClose} size="wide">
      <p className="mb-2 text-sm text-muted">Uma tarefa por linha. Linha começando com <b>#</b> abre uma fase (ex.: <code># Pós-evento</code>). Vale para os eventos que ainda não começaram o checklist; nos que já começaram aparece a opção de trazer as tarefas novas.</p>
      {err && <p className="mb-2 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
      <TextArea rows={22} value={t} onChange={(e) => setT(e.target.value)} className="font-mono text-xs leading-relaxed" />
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn-ghost text-xs" onClick={() => setT(DEFAULT_CHECKLIST)}>Restaurar modelo original</button>
        <span className="text-xs text-muted">{count} tarefas</span>
        <div className="ml-auto flex gap-2">
          <button className="btn-outline" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" disabled={busy || !count} onClick={async () => { setBusy(true); try { await onSave(t.trim()); } catch (e) { setErr((e as Error).message); setBusy(false); } }}>{busy ? 'Salvando…' : 'Salvar modelo'}</button>
        </div>
      </div>
    </Modal>
  );
}
