import { useState } from 'react';
import { useStore } from '../lib/store';
import { DEFAULT_CLAUSES } from '../lib/seed';
import type { Company } from '../lib/types';
import { Card, Field, Input, PageHeader, TextArea } from '../components/ui';
import GoogleCalendarsCard from '../components/GoogleCalendarsCard';

export default function Configuracoes() {
  const { company, saveCompany } = useStore();
  const [c, setC] = useState<Company>(company);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Company>(k: K, v: Company[K]) => { setC((p) => ({ ...p, [k]: v })); setMsg(''); };

  const submit = async () => {
    setBusy(true);
    try { await saveCompany(c); setMsg('Configurações salvas.'); }
    catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Configurações" subtitle="Dados da empresa que saem no contrato, cláusulas padrão e agenda do Google"
        action={<button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Salvando…' : 'Salvar empresa e cláusulas'}</button>} />
      {msg && <p className="mb-4 rounded-md bg-soft px-3 py-2 text-sm">{msg}</p>}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Empresa (CONTRATADA)">
          <div className="space-y-3">
            <Field label="Nome fantasia"><Input value={c.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Razão social"><Input value={c.legalName} onChange={(e) => set('legalName', e.target.value)} /></Field>
            <Field label="CNPJ"><Input value={c.cnpj} onChange={(e) => set('cnpj', e.target.value)} /></Field>
            <Field label="Endereço"><Input value={c.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Cidade/UF"><Input value={c.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="Telefone"><Input value={c.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="E-mail"><Input value={c.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Chave PIX (sai no contrato)"><Input value={c.pix} onChange={(e) => set('pix', e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Cláusulas padrão do contrato" className="xl:col-span-2"
          action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => set('clauses', DEFAULT_CLAUSES)}>Restaurar modelo</button>}>
          <TextArea rows={26} value={c.clauses} onChange={(e) => set('clauses', e.target.value)} className="font-mono text-xs leading-relaxed" />
          <p className="mt-1 text-xs text-muted">Vale para contratos novos. Separe cada cláusula com uma linha em branco; a primeira linha (ex.: "1. DO OBJETO") sai em negrito.</p>
        </Card>
        <GoogleCalendarsCard />
      </div>
    </>
  );
}
