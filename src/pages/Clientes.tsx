import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileSignature, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { contractTotal, dueStatus, useStore } from '../lib/store';
import { brl, dateBR, whatsappLink } from '../lib/format';
import type { Client } from '../lib/types';
import { Badge, Card, Confirm, Empty, Modal, PageHeader, Search } from '../components/ui';
import ClientForm, { emptyClient } from '../components/ClientForm';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Clientes() {
  const { clients, contracts } = useStore();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);
  const navigate = useNavigate();

  const list = useMemo(() => {
    const t = norm(q.trim());
    return clients
      .filter((c) => !t || norm(`${c.name} ${c.doc} ${c.phone} ${c.email} ${c.city}`).includes(t))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, q]);

  return (
    <>
      <PageHeader title="Clientes" subtitle={`${clients.length} clientes cadastrados`}
        action={<button className="btn-primary" onClick={() => setEditing(emptyClient())}><Plus className="h-4 w-4" /> Novo cliente</button>} />
      <div className="mb-4"><Search value={q} onChange={setQ} placeholder="Buscar nome, CPF/CNPJ, telefone…" /></div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line"><tr>{['Nome', 'CPF/CNPJ', 'Telefone', 'E-mail', 'Cidade', 'Contratos'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {list.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-soft/60" onClick={() => navigate(`/clientes/${c.id}`)}>
                <td className="td font-semibold">{c.name} <span className="ml-1 text-xs font-normal text-muted">{c.kind}</span></td>
                <td className="td font-mono text-xs">{c.doc}</td>
                <td className="td">{c.phone}</td>
                <td className="td">{c.email}</td>
                <td className="td">{c.city}</td>
                <td className="td tabular">{contracts.filter((k) => k.clientId === c.id).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="p-4"><Empty>{q ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda. Clique em "Novo cliente".'}</Empty></div>}
      </div>
      <Modal open={!!editing} size="wide" title="Novo cliente" onClose={() => setEditing(null)}>
        {editing && <ClientForm initial={editing} onDone={(c) => { setEditing(null); if (c) navigate(`/clientes/${c.id}`); }} />}
      </Modal>
    </>
  );
}

export function ClienteDetalhe() {
  const { id } = useParams();
  const { clientById, contracts, receivables, canFinance, role, remove } = useStore();
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState(false);
  const navigate = useNavigate();
  const c = clientById(id);
  if (!c) return <Empty>Cliente não encontrado. <Link to="/clientes" className="font-semibold text-primary">Voltar</Link></Empty>;

  const ks = contracts.filter((k) => k.clientId === c.id).sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  const rs = receivables.filter((r) => r.clientId === c.id).sort((a, b) => a.due.localeCompare(b.due));
  const open = rs.filter((r) => !r.paidAt).reduce((s, r) => s + r.amount, 0);
  const paid = rs.filter((r) => r.paidAt).reduce((s, r) => s + (r.paidAmount ?? r.amount), 0);

  return (
    <>
      <Link to="/clientes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" /> Clientes</Link>
      <PageHeader title={c.name} subtitle={[c.kind === 'PJ' ? 'Empresa' : 'Pessoa física', c.doc, c.city].filter(Boolean).join(' · ')}
        action={<div className="flex flex-wrap gap-2">
          {c.phone && <a className="btn-outline" href={whatsappLink(c.phone, `Olá, ${c.name.split(' ')[0]}! Aqui é do Espaço Sunset.`)} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
          <button className="btn-outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Editar</button>
          <button className="btn-primary" onClick={() => navigate(`/contratos/novo?cliente=${c.id}`)}><FileSignature className="h-4 w-4" /> Novo contrato</button>
        </div>} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Dados">
          <dl className="space-y-2 text-sm">
            {[['Telefone', c.phone], ['E-mail', c.email], [c.kind === 'PJ' ? 'IE' : 'RG', c.rg], ['Endereço', c.address], ['Cidade', c.city], ['Observações', c.notes]].map(([k, v]) => v ? (
              <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="whitespace-pre-wrap">{v}</dd></div>
            ) : null)}
          </dl>
          {role === 'Diretoria' && !ks.length && (
            <button className="btn-ghost mt-4 h-8 px-2 text-xs text-danger" onClick={() => setDel(true)}><Trash2 className="h-3.5 w-3.5" /> Apagar cliente</button>
          )}
        </Card>
        <Card title="Contratos e eventos" className="lg:col-span-2">
          {ks.length ? (
            <ul className="divide-y divide-line text-sm">
              {ks.map((k) => (
                <li key={k.id}>
                  <Link to={`/contratos/${k.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                    <span className="w-14 font-mono text-xs text-muted">nº {k.number}</span>
                    <span className="flex-1 font-medium">{k.title || k.eventType}</span>
                    <span className="text-muted">{dateBR(k.eventDate)}</span>
                    <span className="tabular w-28 text-right">{brl(contractTotal(k))}</span>
                    <Badge status={k.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>Nenhum contrato para este cliente.</Empty>}
        </Card>
        {canFinance && (
          <Card title="Financeiro do cliente" className="lg:col-span-3"
            action={<span className="text-sm text-muted">Recebido <b className="text-ok">{brl(paid)}</b> · Em aberto <b className="text-fg">{brl(open)}</b></span>}>
            {rs.length ? (
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {rs.map((r) => (
                    <tr key={r.id}>
                      <td className="td">{r.description}</td>
                      <td className="td">{dateBR(r.due)}</td>
                      <td className="td tabular text-right">{brl(r.amount)}</td>
                      <td className="td text-right"><Badge status={dueStatus(r) === 'Pago' ? 'Recebido' : dueStatus(r)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Empty>Nenhuma conta a receber deste cliente.</Empty>}
          </Card>
        )}
      </div>

      <Modal open={editing} size="wide" title="Editar cliente" onClose={() => setEditing(false)}>
        {editing && <ClientForm initial={c} onDone={() => setEditing(false)} />}
      </Modal>
      <Confirm open={del} title="Apagar cliente" message={<>Apagar <b>{c.name}</b>? Isso não pode ser desfeito.</>}
        onCancel={() => setDel(false)} onConfirm={() => { remove('clients', c.id); navigate('/clientes'); }} />
    </>
  );
}
