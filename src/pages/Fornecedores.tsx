import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { newId, useStore } from '../lib/store';
import { brl } from '../lib/format';
import { PAYABLE_CATEGORIES, type Supplier } from '../lib/types';
import { Confirm, Empty, Field, Input, Modal, PageHeader, Search, Select, TextArea } from '../components/ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function SupplierForm({ initial, onDone }: { initial: Supplier; onDone: () => void }) {
  const { save } = useStore();
  const [s, setS] = useState(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof Supplier>(k: K, v: Supplier[K]) => setS((p) => ({ ...p, [k]: v }));
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!s.name.trim()) return setErr('Preencha o nome.'); save('suppliers', { ...s, name: s.name.trim() }); onDone(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome"><Input value={s.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
        <Field label="Categoria"><Select value={s.category} onChange={(e) => set('category', e.target.value)} options={PAYABLE_CATEGORIES} /></Field>
        <Field label="CPF/CNPJ"><Input value={s.doc ?? ''} onChange={(e) => set('doc', e.target.value)} /></Field>
        <Field label="Telefone"><Input value={s.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="E-mail"><Input type="email" value={s.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Chave PIX / dados bancários"><Input value={s.pix ?? ''} onChange={(e) => set('pix', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Observações"><TextArea rows={2} value={s.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field></div>
      </div>
      {err && <p className="text-sm text-danger">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={onDone}>Cancelar</button>
        <button className="btn-primary">Salvar</button>
      </div>
    </form>
  );
}

export default function Fornecedores() {
  const { suppliers, payables, canFinance, role, remove } = useStore();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [del, setDel] = useState<Supplier | null>(null);
  const list = useMemo(() => {
    const t = norm(q.trim());
    return suppliers.filter((s) => !t || norm(`${s.name} ${s.category} ${s.doc ?? ''}`).includes(t)).sort((a, b) => a.name.localeCompare(b.name));
  }, [suppliers, q]);
  const openOf = (id: string) => payables.filter((p) => p.supplierId === id && !p.paidAt).reduce((s, p) => s + p.amount, 0);

  return (
    <>
      <PageHeader title="Fornecedores" subtitle={`${suppliers.length} cadastrados`}
        action={<button className="btn-primary" onClick={() => setEditing({ id: newId(), name: '', category: 'Buffet' })}><Plus className="h-4 w-4" /> Novo fornecedor</button>} />
      <div className="mb-4"><Search value={q} onChange={setQ} placeholder="Buscar nome, categoria…" /></div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line"><tr>{['Nome', 'Categoria', 'Telefone', 'PIX', ...(canFinance ? ['Em aberto'] : []), ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((s) => (
              <tr key={s.id}>
                <td className="td font-semibold">{s.name}</td>
                <td className="td">{s.category}</td>
                <td className="td">{s.phone}</td>
                <td className="td text-xs">{s.pix}</td>
                {canFinance && <td className="td tabular">{openOf(s.id) ? brl(openOf(s.id)) : ''}</td>}
                <td className="td"><div className="flex justify-end gap-1">
                  <button className="btn-ghost h-8 px-2" onClick={() => setEditing(s)} aria-label="Editar"><Pencil className="h-3.5 w-3.5" /></button>
                  {role === 'Diretoria' && <button className="btn-ghost h-8 px-2 text-danger" onClick={() => setDel(s)} aria-label="Apagar"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="p-4"><Empty>Nenhum fornecedor.</Empty></div>}
      </div>
      <Modal open={!!editing} title={editing?.name ? 'Editar fornecedor' : 'Novo fornecedor'} onClose={() => setEditing(null)}>
        {editing && <SupplierForm initial={editing} onDone={() => setEditing(null)} />}
      </Modal>
      <Confirm open={!!del} title="Apagar fornecedor" message={<>Apagar <b>{del?.name}</b>? As contas dele continuam, só sem o vínculo.</>}
        onCancel={() => setDel(null)} onConfirm={() => { if (del) remove('suppliers', del.id); setDel(null); }} />
    </>
  );
}
