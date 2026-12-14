import { useState } from 'react';
import { useStore } from '../lib/store';
import { DEFAULT_COMPANY } from '../lib/seed';
import { CONTRACT_FIELDS } from '../lib/contractTemplate';
import type { Company } from '../lib/types';
import { Card, Field, Input, PageHeader, TextArea } from '../components/ui';
import GoogleCalendarsCard from '../components/GoogleCalendarsCard';
import MeEventosCard from '../components/MeEventosCard';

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
      <PageHeader title="Configurações" subtitle="Dados da empresa, modelo do contrato, Me Eventos e agenda do Google"
        action={<button className="btn-primary" disabled={busy} onClick={submit}>{busy ? 'Salvando…' : 'Salvar empresa e modelo'}</button>} />
      {msg && <p className="mb-4 rounded-md bg-soft px-3 py-2 text-sm">{msg}</p>}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Empresa (LOCADORA)">
          <div className="space-y-3">
            <Field label="Nome fantasia"><Input value={c.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Razão social"><Input value={c.legalName} onChange={(e) => set('legalName', e.target.value)} /></Field>
            <Field label="CNPJ"><Input value={c.cnpj} onChange={(e) => set('cnpj', e.target.value)} /></Field>
            <Field label="Endereço"><Input value={c.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Cidade/UF"><Input value={c.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label="Telefone"><Input value={c.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="E-mail"><Input value={c.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Chave PIX"><Input value={c.pix} onChange={(e) => set('pix', e.target.value)} /></Field>
            <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Representante legal (assina o contrato)</p>
            <Field label="Nome"><Input value={c.repName} onChange={(e) => set('repName', e.target.value)} /></Field>
            <Field label="RG"><Input value={c.repRg} onChange={(e) => set('repRg', e.target.value)} /></Field>
            <Field label="CPF"><Input value={c.repCpf} onChange={(e) => set('repCpf', e.target.value)} /></Field>
            <Field label="Dados de pagamento (saem no contrato, abaixo das parcelas)"><TextArea rows={3} value={c.paymentInfo} onChange={(e) => set('paymentInfo', e.target.value)} /></Field>
            <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Orçamentos</p>
            <Field label="Condições de pagamento padrão"><TextArea rows={3} value={c.quoteTerms} onChange={(e) => set('quoteTerms', e.target.value)} /></Field>
            <Field label="Validade do orçamento (dias)"><Input inputMode="numeric" value={c.quoteValidity} onChange={(e) => set('quoteValidity', e.target.value.replace(/\D/g, ''))} /></Field>
          </div>
        </Card>
        <Card title="Modelo do contrato" className="xl:col-span-2"
          action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => set('contractTemplate', DEFAULT_COMPANY.contractTemplate)}>Restaurar modelo original</button>}>
          <TextArea rows={30} value={c.contractTemplate} onChange={(e) => set('contractTemplate', e.target.value)} className="font-mono text-xs leading-relaxed" />
          <p className="mt-1 text-xs text-muted">Vale para contratos novos (os já criados guardam o próprio texto e podem usar "Usar modelo padrão"). Parágrafos separados por linha em branco; <b>**texto**</b> sai em negrito; "# " no começo = título centralizado; "- " = item de lista; [[parcelas]], [[assinaturas]], [[testemunhas]] e [[nova pagina]] montam essas partes.</p>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-semibold text-primary">Campos que o sistema preenche</summary>
            <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {CONTRACT_FIELDS.map(([key, label]) => <li key={key}><code className="rounded bg-soft px-1">{`{{${key}}}`}</code> <span className="text-muted">{label}</span></li>)}
            </ul>
          </details>
        </Card>
        <MeEventosCard />
        <GoogleCalendarsCard />
      </div>
    </>
  );
}
