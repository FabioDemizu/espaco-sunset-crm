import { useState } from 'react';
import { newId, useStore } from '../lib/store';
import { todayISO } from '../lib/format';
import type { Client } from '../lib/types';
import { Field, Input, Select, TextArea } from './ui';

export const emptyClient = (): Client => ({
  id: newId(), kind: 'PF', name: '', doc: '', rg: '', phone: '', email: '', address: '', city: '', notes: '', createdAt: todayISO(),
});

/** Cadastro / edição de cliente. Devolve o cliente salvo. */
export default function ClientForm({ initial, onDone }: { initial: Client; onDone: (c?: Client) => void }) {
  const { save } = useStore();
  const [c, setC] = useState(initial);
  const [err, setErr] = useState('');
  const set = <K extends keyof Client>(k: K, v: Client[K]) => setC((p) => ({ ...p, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!c.name.trim()) return setErr('Preencha o nome.');
    const clean = { ...c, name: c.name.trim() };
    save('clients', clean);
    onDone(clean);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-2">
          <Field label="Tipo">
            <Select value={c.kind} onChange={(e) => set('kind', e.target.value as Client['kind'])}
              options={[{ value: 'PF', label: 'Pessoa física' }, { value: 'PJ', label: 'Empresa' }]} />
          </Field>
        </div>
        <div className="sm:col-span-4">
          <Field label={c.kind === 'PJ' ? 'Razão social' : 'Nome completo'}><Input value={c.name} onChange={(e) => set('name', e.target.value)} autoFocus /></Field>
        </div>
        <div className="sm:col-span-3"><Field label={c.kind === 'PJ' ? 'CNPJ' : 'CPF'}><Input value={c.doc} onChange={(e) => set('doc', e.target.value)} /></Field></div>
        <div className="sm:col-span-3"><Field label={c.kind === 'PJ' ? 'Inscrição estadual' : 'RG (com órgão, ex.: SSP/SP)'}><Input value={c.rg ?? ''} onChange={(e) => set('rg', e.target.value)} /></Field></div>
        <div className="sm:col-span-3"><Field label="Telefone / WhatsApp"><Input value={c.phone} onChange={(e) => set('phone', e.target.value)} /></Field></div>
        <div className="sm:col-span-3"><Field label="E-mail"><Input type="email" value={c.email} onChange={(e) => set('email', e.target.value)} /></Field></div>
        <div className="sm:col-span-4"><Field label="Endereço" hint="Rua, nº, bairro, CEP"><Input value={c.address} onChange={(e) => set('address', e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="Cidade/UF"><Input value={c.city} onChange={(e) => set('city', e.target.value)} /></Field></div>
        {c.kind === 'PJ' && (<>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted sm:col-span-6">Representante que assina o contrato</p>
          <div className="sm:col-span-3"><Field label="Nome do representante"><Input value={c.repName ?? ''} onChange={(e) => set('repName', e.target.value)} /></Field></div>
          <div className="sm:col-span-3"><Field label="CPF do representante"><Input value={c.repCpf ?? ''} onChange={(e) => set('repCpf', e.target.value)} /></Field></div>
          <div className="sm:col-span-2"><Field label="RG do representante"><Input value={c.repRg ?? ''} placeholder="Ex.: 39.851.491-X SSP/SP" onChange={(e) => set('repRg', e.target.value)} /></Field></div>
          <div className="sm:col-span-4"><Field label="Endereço do representante"><Input value={c.repAddress ?? ''} placeholder="Rua, nº, bairro, CEP, cidade - UF" onChange={(e) => set('repAddress', e.target.value)} /></Field></div>
        </>)}
        <div className="sm:col-span-6"><Field label="Observações"><TextArea rows={3} value={c.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field></div>
      </div>
      {err && <p className="text-sm font-medium text-danger">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-outline" onClick={() => onDone()}>Cancelar</button>
        <button type="submit" className="btn-primary">Salvar cliente</button>
      </div>
    </form>
  );
}
