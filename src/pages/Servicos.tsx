import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { CalendarPlus, Copy, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { newId, useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { brl, todayISO } from '../lib/format';
import { EVENT_TYPES, SERVICE_KINDS, type Service } from '../lib/types';
import { loadMeCatalog, refreshMeCatalog } from '../lib/meeventos';
import { adjust, nameForYear, nameYear, servicesFromMe } from '../lib/services';
import { Confirm, Empty, Field, Input, Modal, NumberInput, PageHeader, Search, Select, Stat, TextArea } from '../components/ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ROUND = [{ value: '0', label: 'Sem arredondar' }, { value: '10', label: 'Para cima, de 10 em 10' }, { value: '50', label: 'Para cima, de 50 em 50' }, { value: '100', label: 'Para cima, de 100 em 100' }];

export default function Servicos() {
  const { services, save, saveMany } = useStore();
  const { user } = useAuth();
  const today = todayISO();
  const [q, setQ] = useState('');
  const [year, setYear] = useState('');
  const [type, setType] = useState('');
  const [showOff, setShowOff] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<{ s: Service; title: string } | null>(null);
  const [del, setDel] = useState<Service[] | null>(null);
  const [bulk, setBulk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const live = useMemo(() => services.filter((s) => !s.deleted), [services]);
  const years = useMemo(() => [...new Set(live.map((s) => nameYear(s.name)).filter(Boolean) as number[])].sort(), [live]);
  const rows = useMemo(() => {
    const t = norm(q);
    return live
      .filter((s) => (showOff || s.active)
        && (!year || (year === 'sem' ? !nameYear(s.name) : nameYear(s.name) === Number(year)))
        && (!type || (type === 'qualquer' ? !s.eventType : s.eventType === type))
        && (!t || t.split(/\s+/).every((w) => norm(`${s.name} ${s.details}`).includes(w))))
      .sort((a, b) => (nameYear(b.name) ?? 0) - (nameYear(a.name) ?? 0) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [live, q, year, type, showOff]);
  const chosen = live.filter((s) => sel.has(s.id));
  const stamp = (s: Service): Service => ({ ...s, updatedAt: today, updatedBy: user?.name });

  /** Traz os modelos do Me Eventos que ainda não estão aqui (os excluídos não voltam). */
  const importMe = async (fresh: boolean) => {
    setBusy(true); setErr('');
    try {
      const cat = fresh ? await refreshMeCatalog() : await loadMeCatalog();
      const add = servicesFromMe(cat?.items ?? [], services, today);
      if (add.length) await saveMany('services', add);
      if (fresh || add.length) setMsg(add.length ? `${add.length} modelo(s) novo(s) do Me Eventos adicionados.` : 'Nenhum modelo novo no Me Eventos.');
    } catch (e) { if (fresh) setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { void importMe(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const blank = (): Service => ({ id: newId(), name: '', kind: 'Serviço', price: 0, details: '', active: true, createdAt: today });
  const duplicate = (s: Service) => {
    const y = nameYear(s.name);
    setEdit({ title: 'Duplicar serviço', s: { ...s, id: newId(), meId: undefined, name: y ? nameForYear(s.name, y + 1) : `${s.name} (cópia)`, active: true, createdAt: today, updatedAt: undefined, updatedBy: undefined } });
  };
  const setActive = async (list: Service[], active: boolean) => { await saveMany('services', list.map((s) => stamp({ ...s, active }))); setSel(new Set()); setMsg(active ? 'Serviços ativados.' : 'Serviços desativados: não aparecem mais no orçamento.'); };
  const toggle = (id: string) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <>
      <PageHeader title="Serviços" subtitle="Modelos de serviços e produtos que entram nos orçamentos, com valor e o que está incluso"
        action={<div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => importMe(true)} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Trazer do Me Eventos</button>
          <button className="btn-primary" onClick={() => setEdit({ s: blank(), title: 'Novo serviço' })}><Plus className="h-4 w-4" /> Novo serviço</button>
        </div>} />
      {err && <p className="mb-4 rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      {msg && <p className="mb-4 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok" role="status">{msg}</p>}

      <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Ativos (aparecem no orçamento)" value={live.filter((s) => s.active).length} tone="ok" />
        <Stat label="Vindos do Me Eventos" value={live.filter((s) => s.meId).length} />
        <Stat label="Criados no CRM" value={live.filter((s) => !s.meId).length} />
        <Stat label="Desativados" value={live.filter((s) => !s.active).length} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Search value={q} onChange={setQ} placeholder="Buscar: casamento sábado…" />
        <Select className="w-auto" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Ano"
          options={[{ value: '', label: 'Todos os anos' }, ...years.map((y) => ({ value: String(y), label: String(y) })), { value: 'sem', label: 'Sem ano no nome' }]} />
        <Select className="w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de evento"
          options={[{ value: '', label: 'Todos os tipos de evento' }, { value: 'qualquer', label: 'Qualquer evento' }, ...EVENT_TYPES]} />
        <label className="ml-1 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-primary" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Mostrar desativados</label>
      </div>

      {!rows.length ? <Empty>{live.length ? 'Nada encontrado.' : <>Nenhum serviço ainda. Clique em <b>Trazer do Me Eventos</b> ou em <b>Novo serviço</b>.</>}</Empty> : (
        <div className="card overflow-hidden">
          {chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-soft px-4 py-2 text-sm">
              <span className="mr-1"><b>{chosen.length}</b> selecionado(s)</span>
              <button className="btn-ghost h-8 px-2 text-xs text-primary" onClick={() => setBulk(true)}><CalendarPlus className="h-3.5 w-3.5" /> Duplicar para outro ano</button>
              <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setActive(chosen, true)}>Ativar</button>
              <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setActive(chosen, false)}>Desativar</button>
              <button className="btn-ghost h-8 px-2 text-xs text-danger" onClick={() => setDel(chosen)}><Trash2 className="h-3.5 w-3.5" /> Excluir</button>
              <button className="btn-ghost h-8 px-2 text-xs" onClick={() => setSel(new Set())}>Limpar seleção</button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr>
                <th className="th w-10"><input type="checkbox" className="accent-primary" aria-label="Selecionar todos" checked={rows.every((s) => sel.has(s.id))}
                  onChange={(e) => setSel(e.target.checked ? new Set([...sel, ...rows.map((s) => s.id)]) : new Set([...sel].filter((id) => !rows.some((s) => s.id === id))))} /></th>
                <th className="th">Serviço / produto</th><th className="th">Evento</th><th className="th text-right">Valor</th><th className="th w-32" />
              </tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((s) => (
                  <tr key={s.id} className={clsx('hover:bg-soft', !s.active && 'opacity-60')}>
                    <td className="td"><input type="checkbox" className="accent-primary" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Selecionar ${s.name}`} /></td>
                    <td className="td cursor-pointer" onClick={() => setEdit({ s, title: 'Editar serviço' })}>
                      <p className="font-semibold">{s.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <span className="rounded-full bg-soft px-2 py-0.5">{s.kind}</span>
                        {s.meId ? <span className="rounded-full bg-info/10 px-2 py-0.5 text-info">Me Eventos</span> : <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">Criado no CRM</span>}
                        {!s.active && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-warn">Desativado</span>}
                        {s.details && <span className="max-w-md truncate">{s.details.split('\n').find((l) => l.trim())}</span>}
                      </p>
                    </td>
                    <td className="td whitespace-nowrap">{s.eventType || <span className="text-muted">Qualquer</span>}</td>
                    <td className="td tabular whitespace-nowrap text-right font-semibold">{s.price ? brl(s.price) : <span className="font-normal text-muted">a definir</span>}</td>
                    <td className="td whitespace-nowrap text-right">
                      <button className="btn-ghost h-8 px-2" onClick={() => setEdit({ s, title: 'Editar serviço' })} aria-label={`Editar ${s.name}`} title="Editar"><Pencil className="h-4 w-4" /></button>
                      <button className="btn-ghost h-8 px-2" onClick={() => duplicate(s)} aria-label={`Duplicar ${s.name}`} title="Duplicar"><Copy className="h-4 w-4" /></button>
                      <button className="btn-ghost h-8 px-2 text-danger" onClick={() => setDel([s])} aria-label={`Excluir ${s.name}`} title="Excluir"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={!!edit} title={edit?.title ?? ''} size="wide" onClose={() => setEdit(null)}>
        {edit && <ServiceForm initial={edit.s} isNew={!services.some((s) => s.id === edit.s.id)} names={live}
          onCancel={() => setEdit(null)} onSave={(s) => { save('services', stamp(s)); setEdit(null); setMsg(`"${s.name}" salvo.`); }} />}
      </Modal>
      <Modal open={bulk} title="Duplicar para outro ano" size="wide" onClose={() => setBulk(false)}>
        {bulk && <BulkYear list={chosen} all={live} onCancel={() => setBulk(false)} onDone={async (add, off) => {
          await saveMany('services', [...add.map(stamp), ...off.map((s) => stamp({ ...s, active: false }))]);
          setBulk(false); setSel(new Set()); setMsg(`${add.length} serviço(s) criado(s)${off.length ? `; ${off.length} original(is) desativado(s)` : ''}.`);
        }} />}
      </Modal>
      <Confirm open={!!del} title="Excluir serviço" confirmLabel="Excluir"
        message={del && (del.length === 1 ? <>Excluir <b>{del[0].name}</b>? Ele some da lista e dos modelos do orçamento (os orçamentos já feitos não mudam).</>
          : <>Excluir {del.length} serviços? Eles somem da lista e dos modelos do orçamento (os orçamentos já feitos não mudam).</>)}
        onCancel={() => setDel(null)}
        onConfirm={async () => { const list = del ?? []; setDel(null); await saveMany('services', list.map((s) => stamp({ ...s, deleted: true, active: false }))); setSel(new Set()); setMsg(`${list.length} serviço(s) excluído(s).`); }} />
    </>
  );
}

function ServiceForm({ initial, isNew, names, onSave, onCancel }: { initial: Service; isNew: boolean; names: Service[]; onSave: (s: Service) => void; onCancel: () => void }) {
  const [s, setS] = useState(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof Service>(k: K, v: Service[K]) => { setS((p) => ({ ...p, [k]: v })); setErr(''); };
  const submit = () => {
    const name = s.name.trim();
    if (!name) { setErr('Dê um nome ao serviço.'); return; }
    if (names.some((x) => x.id !== s.id && norm(x.name) === norm(name))) { setErr('Já existe um serviço com esse nome.'); return; }
    onSave({ ...s, name, details: s.details.trim() });
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-6"><Field label="Nome (como sai no orçamento)"><Input value={s.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: 2027 LOCAÇÃO CASAMENTO ESPAÇO SUNSET (SÁBADO)" autoFocus /></Field></div>
        <div className="sm:col-span-2"><Field label="Tipo"><Select value={s.kind} onChange={(e) => set('kind', e.target.value as Service['kind'])} options={SERVICE_KINDS} /></Field></div>
        <div className="sm:col-span-2"><Field label="Para qual evento"><Select value={s.eventType ?? ''} onChange={(e) => set('eventType', e.target.value || undefined)} options={[{ value: '', label: 'Qualquer evento' }, ...EVENT_TYPES]} /></Field></div>
        <div className="sm:col-span-2"><Field label="Valor (R$)"><NumberInput money value={s.price} onValue={(n) => set('price', n)} /></Field></div>
        <div className="sm:col-span-6"><Field label="O que está incluso (sai na proposta)"><TextArea rows={12} value={s.details} onChange={(e) => set('details', e.target.value)} placeholder={'Itens inclusos neste orçamento:\n• Salões climatizados\n• …'} /></Field></div>
        <div className="sm:col-span-6"><Field label="Anotação interna (não sai na proposta)"><Input value={s.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} placeholder="Ex.: preço especial de Black Friday, válido até 30/11" /></Field></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-primary" checked={s.active} onChange={(e) => set('active', e.target.checked)} /> Ativo: aparece nos modelos do orçamento</label>
      {s.meId && !isNew && <p className="text-xs text-muted">Veio do Me Eventos. O que você mudar aqui fica só no CRM: a sincronização não apaga as suas mudanças.</p>}
      {err && <p className="rounded-md bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{err}</p>}
      <div className="flex justify-end gap-2 border-t border-line pt-3">
        <button className="btn-outline" onClick={onCancel}>Cancelar</button>
        <button className="btn-primary" onClick={submit}>Salvar</button>
      </div>
    </div>
  );
}

function BulkYear({ list, all, onDone, onCancel }: { list: Service[]; all: Service[]; onDone: (add: Service[], off: Service[]) => void; onCancel: () => void }) {
  const today = todayISO();
  const [year, setYear] = useState(() => Math.max(Number(today.slice(0, 4)), ...list.map((s) => nameYear(s.name) ?? 0)) + 1);
  const [pct, setPct] = useState(0);
  const [round, setRound] = useState('100');
  const [off, setOff] = useState(false);
  const taken = new Set(all.map((s) => norm(s.name)));
  const plan = list.map((s) => {
    const name = nameForYear(s.name, year);
    return { s, name, price: adjust(s.price, pct, Number(round)), exists: taken.has(norm(name)) };
  });
  const ok = plan.filter((p) => !p.exists);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Ano novo"><Select value={String(year)} onChange={(e) => setYear(Number(e.target.value))}
          options={Array.from({ length: 6 }, (_, i) => String(Number(today.slice(0, 4)) + i))} /></Field>
        <Field label="Reajuste (%)"><NumberInput decimals={2} value={pct} showZero onValue={setPct} /></Field>
        <div className="sm:col-span-2"><Field label="Arredondar o valor"><Select value={round} onChange={(e) => setRound(e.target.value)} options={ROUND} /></Field></div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-primary" checked={off} onChange={(e) => setOff(e.target.checked)} /> Desativar os originais (deixam de aparecer no orçamento)</label>
      <div className="max-h-[45vh] overflow-auto rounded-md border border-line">
        <table className="w-full text-sm">
          <thead><tr><th className="th">Novo serviço</th><th className="th text-right">Valor atual</th><th className="th text-right">Valor novo</th></tr></thead>
          <tbody className="divide-y divide-line">
            {plan.map((p) => (
              <tr key={p.s.id} className={clsx(p.exists && 'opacity-50')}>
                <td className="td">{p.name}{p.exists && <span className="ml-2 text-xs text-warn">já existe, não será criado</span>}</td>
                <td className="td tabular text-right text-muted">{brl(p.s.price)}</td>
                <td className="td tabular text-right font-semibold">{brl(p.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">A descrição (o que está incluso) é copiada igual. Depois dá para editar cada um.</p>
      <div className="flex justify-end gap-2 border-t border-line pt-3">
        <button className="btn-outline" onClick={onCancel}>Cancelar</button>
        <button className="btn-primary" disabled={!ok.length} onClick={() => onDone(
          ok.map((p) => ({ ...p.s, id: newId(), meId: undefined, name: p.name, price: p.price, active: true, createdAt: today, updatedAt: undefined, updatedBy: undefined })),
          off ? ok.map((p) => p.s) : [],
        )}>Criar {ok.length} serviço(s)</button>
      </div>
    </div>
  );
}
