// Me Eventos → CRM. Funções puras (sem rede), usadas pela sincronização em api/meeventos-sync.js.
// Tudo o que vem do Me Eventos ganha um id fixo ("me-…"), então sincronizar de novo atualiza em vez de duplicar.

export const API_PATH = '/api/v1';

const str = (v) => (v == null ? '' : String(v)).trim();
const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
const isoDate = (v) => { const s = str(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith('0000') ? s : ''; };
const digits = (v) => str(v).replace(/\D/g, '');
export const norm = (v) => str(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const titleCase = (v) => str(v).toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const sameText = (a, b) => norm(a) === norm(b);

const EVENT_TYPE = { Debutante: '15 Anos', 'Aniversário': 'Aniversário', Workshop: 'Corporativo' };
const KNOWN_TYPES = ['Casamento', 'Aniversário', '15 Anos', 'Formatura', 'Corporativo', 'Confraternização', 'Chá de Bebê', 'Batizado', 'Bodas', 'Outro'];
export function eventType(t) {
  const v = EVENT_TYPE[str(t)] ?? str(t);
  return KNOWN_TYPES.find((k) => sameText(k, v)) ?? 'Outro';
}

export function contractStatus(s) {
  if (s === 'Cancelado') return 'Cancelado';
  if (s === 'Eventos Anteriores') return 'Realizado';
  return 'Assinado';
}

const METHODS = { 'Boleto Bancário': 'Boleto', Boleto: 'Boleto', PIX: 'PIX', Pix: 'PIX', Dinheiro: 'Dinheiro', Cheque: 'Cheque', 'Cartão de Crédito': 'Cartão de crédito', 'Cartão de Débito': 'Cartão de débito', 'Transferência': 'Transferência' };
const method = (m) => METHODS[str(m)] ?? (str(m) && str(m) !== 'Não Informado' ? str(m) : undefined);

export const clientId = (meId) => `me-c-${meId}`;
export const contractId = (meId) => `me-e-${meId}`;
export const installmentId = (finId) => `f${finId}`;

/** Cliente do Me Eventos no formato do CRM. */
export function mapClient(c) {
  const pj = str(c.tipocadastro) === '1';
  const join = (...p) => p.map(str).filter(Boolean).join(', ');
  const street = pj && str(c.enderecopj) ? join(`${str(c.enderecopj)} ${str(c.numeropj)}`.trim(), c.complementopj, c.bairropj, c.ceppj && `CEP ${str(c.ceppj)}`)
    : join(`${str(c.endereco)} ${str(c.numero)}`.trim(), c.complemento, c.bairro, c.cep && `CEP ${str(c.cep)}`);
  const city = pj && str(c.cidadepj) ? [str(c.cidadepj), str(c.estadopj)].filter(Boolean).join(' - ') : [str(c.cidade), str(c.estado)].filter(Boolean).join(' - ');
  const phone = str(c.celular) || str(c.telefone) || str(c.telefone2);
  const notes = [str(c.anotacoes), str(c.profissao) && `Profissão: ${str(c.profissao)}`, str(c.estadocivil) && `Estado civil: ${str(c.estadocivil)}`,
    str(c.nacionalidade) && `Nacionalidade: ${str(c.nacionalidade)}`, isoDate(c.datadenascimento) && `Nascimento: ${isoDate(c.datadenascimento).split('-').reverse().join('/')}`,
    str(c.email2) && `Outro e-mail: ${str(c.email2)}`, str(c.telefone) && str(c.telefone) !== phone && `Telefone: ${str(c.telefone)}`].filter(Boolean).join('\n');
  return {
    id: clientId(c.id),
    kind: pj ? 'PJ' : 'PF',
    name: pj ? str(c.razaosocial) || str(c.nomefantasia) || str(c.nome) : str(c.nome),
    doc: pj ? str(c.cnpjpj) || str(c.cpf) : str(c.cpf),
    rg: str(c.rg) || undefined,
    phone,
    email: str(c.email),
    address: street,
    city,
    ...(pj ? { repName: str(c.responsavel) || str(c.nome), repCpf: str(c.cnpjpj) ? str(c.cpf) || undefined : undefined } : {}),
    notes: notes || undefined,
    createdAt: isoDate(c.datadecadastro) || new Date().toISOString().slice(0, 10),
    meId: str(c.id),
  };
}

/** Acha, entre os clientes já cadastrados no CRM, o mesmo cliente (CPF/CNPJ, ou nome igual). */
export function findExistingClient(mapped, crmClients) {
  const byMe = crmClients.find((x) => x.meId === mapped.meId || x.id === mapped.id);
  if (byMe) return byMe;
  const doc = digits(mapped.doc);
  if (doc.length >= 11) { const d = crmClients.find((x) => digits(x.doc) === doc && !x.meId); if (d) return d; }
  const name = norm(mapped.name);
  if (name.split(' ').length >= 2) {
    const n = crmClients.filter((x) => norm(x.name) === name && !x.meId);
    if (n.length === 1) return n[0];
  }
  return undefined;
}

/** Junta o que veio do Me Eventos com o que já está no CRM: campo vazio no Me Eventos não apaga o do CRM. */
export function mergeClient(existing, mapped) {
  if (!existing) return mapped;
  const out = { ...existing, meId: mapped.meId };
  for (const [k, v] of Object.entries(mapped)) {
    if (k === 'id' || k === 'createdAt') continue;
    if (v !== undefined && v !== '' && (existing[k] === undefined || existing[k] === '' || k === 'phone' || k === 'email' || k === 'address' || k === 'city' || k === 'doc')) out[k] = v;
  }
  return out;
}

const finDue = (f) => isoDate(f.data_vencimento) || isoDate(f.datapagamento) || isoDate(f.datacompetencia);
const finTotal = (f) => num(num(f.valor) + num(f.juros) + num(f.multa) - num(f.desconto));
function finDescription(f) {
  const d = titleCase(f.descricao).replace(/\s+/g, ' ');
  const n = Number(f.numeroparcela) || 0;
  if (!d || /^parcelas?$/i.test(d)) return n ? `Parcela ${n}` : 'Parcela';
  return n > 1 && !/\d/.test(d) ? `${d} ${n}` : d;
}

/** Monta o contrato do CRM para um evento do Me Eventos (com as parcelas do financeiro). */
export function mapContract(ev, fins, { existing, clientId: cid, number, seller }) {
  const rows = [...fins].sort((a, b) => finDue(a).localeCompare(finDue(b)) || (Number(a.numeroparcela) || 0) - (Number(b.numeroparcela) || 0));
  const meInst = rows.map((f) => ({ id: installmentId(f.id), due: finDue(f), amount: num(f.valor), description: finDescription(f), method: method(f.mododepagamento) }));
  const total = num(meInst.reduce((s, p) => s + p.amount, 0));
  const notes = [str(ev.observacao), str(ev.informacoes), `Importado do Me Eventos (evento nº ${ev.id}${str(ev.codigointerno) ? `, código ${str(ev.codigointerno)}` : ''}).`].filter(Boolean).join('\n');
  const base = {
    clientId: cid,
    eventType: eventType(ev.tipoEvento),
    title: str(ev.nomeevento) || `${str(ev.tipoEvento)} ${str(ev.nomeCliente)}`.trim(),
    eventDate: isoDate(ev.dataevento),
    startTime: str(ev.horaevento).slice(0, 5),
    guests: Number(ev.convidados) || 0,
    status: contractStatus(ev.status),
    meId: str(ev.id),
  };
  if (!existing) {
    return {
      id: contractId(ev.id), number, ...base, endTime: '', durationHours: undefined,
      items: [{ id: 'me-total', description: 'Locação do espaço', qty: 1, price: total, details: '' }],
      discount: 0, installments: meInst, clauses: '', contractDate: isoDate(ev.datadecadastro) || undefined,
      notes, seller: seller || undefined, createdAt: isoDate(ev.datadecadastro) || new Date().toISOString().slice(0, 10),
      signedAt: base.status === 'Cancelado' ? undefined : isoDate(ev.datadecadastro) || undefined,
      meCancelled: base.status === 'Cancelado' || undefined,
    };
  }
  // Já existe: atualiza o que é do Me Eventos e preserva o que foi feito no CRM (itens extras, texto, desconto…).
  const own = (existing.installments ?? []).filter((p) => !/^f\d+$/.test(p.id));
  const items = existing.items?.length === 1 && existing.items[0].id === 'me-total' ? [{ ...existing.items[0], price: total }] : existing.items;
  // Um cancelamento feito no CRM não é desfeito pela sincronização.
  const status = existing.status === 'Cancelado' && base.status !== 'Cancelado' && !existing.meCancelled ? 'Cancelado' : base.status;
  return {
    ...existing, ...base, status, number: existing.number || number, items,
    installments: [...own, ...meInst].sort((a, b) => a.due.localeCompare(b.due)),
    notes: existing.notes && existing.notes.includes('Importado do Me Eventos') ? notes : [existing.notes, notes].filter(Boolean).join('\n'),
    seller: existing.seller || seller || undefined,
    meCancelled: base.status === 'Cancelado' || undefined,
  };
}

/** Conta a receber de uma parcela do financeiro do Me Eventos (mesmo id que a tela de contrato usa). */
export function mapReceivable(f, contract, existing) {
  const paid = str(f.pago) === 'sim';
  const r = {
    ...(existing ?? {}),
    id: `${contract.id}:${installmentId(f.id)}`,
    contractId: contract.id,
    clientId: contract.clientId,
    description: `Contrato nº ${contract.number} · ${finDescription(f)}`,
    due: finDue(f),
    amount: num(f.valor),
    method: method(f.mododepagamento) ?? existing?.method,
    meId: str(f.id),
  };
  if (paid) { r.paidAt = isoDate(f.datapagamento) || r.due; r.paidAmount = finTotal(f); }
  else if (existing?.paidAt && !existing.mePaid) { /* baixa feita no CRM: mantém */ }
  else { delete r.paidAt; delete r.paidAmount; }
  r.mePaid = paid || undefined;
  if (!r.method) delete r.method;
  return r;
}

// ---------------------------------------------------------------------------
// Receitas da planilha de caixa que são o mesmo pagamento de uma parcela do Me Eventos.
// ---------------------------------------------------------------------------
const STOP = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E', 'EVENTO', 'PARCELA', 'PARCELAS', 'ENTRADA', 'REF', 'AO', 'PIX', 'TED', 'SINAL']);
const tokens = (s) => norm(s).split(' ').filter((t) => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t));
const days = (a, b) => Math.abs((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86400000);

/** Mesma pessoa? Primeiro nome igual e, se os dois tiverem sobrenome, pelo menos um sobrenome em comum. */
export function sameName(meName, text) {
  const a = tokens(meName); const b = new Set(tokens(text));
  if (!a.length || !b.has(a[0])) return false;
  return a.length < 2 || a.slice(1).some((t) => b.has(t));
}

/**
 * paid: [{ id, date, amount, name }] pagamentos do Me Eventos; receitas: [{ id, date, amount, name }] da planilha.
 * Devolve Map(idDaPlanilha → [ids do Me Eventos]). Passos, do mais seguro ao mais solto:
 * 1) mesmo valor, mesmo nome, até 7 dias; 2) mesmo valor, até 7 dias; 3) mesmo nome, valor quase igual (centavos), até 45 dias;
 * 4) mesmo nome: um PIX da planilha que pagou 2 ou 3 parcelas juntas (soma igual), até 60 dias.
 */
export function matchPlanilha(paid, receitas) {
  const out = new Map();
  const used = new Set();
  const near = (a, b) => Math.abs(a - b) <= Math.max(5, b * 0.01);
  const pass = (ok) => {
    for (const p of paid) {
      if (used.has(p.id)) continue;
      let best; let bestD = Infinity;
      for (const r of receitas) {
        if (out.has(r.id)) continue;
        const d = days(r.date, p.date);
        if (ok(p, r, d) && d < bestD) { best = r; bestD = d; }
      }
      if (best) { out.set(best.id, [p.id]); used.add(p.id); }
    }
  };
  const exact = (p, r) => Math.abs(r.amount - p.amount) <= 0.01;
  pass((p, r, d) => exact(p, r) && d <= 7 && sameName(p.name, r.name));
  pass((p, r, d) => exact(p, r) && d <= 7);
  pass((p, r, d) => near(r.amount, p.amount) && d <= 45 && sameName(p.name, r.name));
  for (const r of receitas) {
    if (out.has(r.id)) continue;
    const c = paid.filter((p) => !used.has(p.id) && days(r.date, p.date) <= 60 && sameName(p.name, r.name)).slice(0, 14);
    let hit;
    for (let i = 0; i < c.length && !hit; i++) for (let j = i + 1; j < c.length && !hit; j++) {
      if (near(c[i].amount + c[j].amount, r.amount)) hit = [c[i], c[j]];
      for (let k = j + 1; k < c.length && !hit; k++) if (near(c[i].amount + c[j].amount + c[k].amount, r.amount)) hit = [c[i], c[j], c[k]];
    }
    if (hit) { out.set(r.id, hit.map((p) => p.id)); hit.forEach((p) => used.add(p.id)); }
  }
  return out;
}

/** Comparação que não liga para a ordem das chaves (o banco devolve o JSON com outra ordem). */
export function same(a, b) {
  const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => [k, canon(v[k])])) : v);
  return JSON.stringify(canon(a)) === JSON.stringify(canon(b));
}

/**
 * Calcula tudo o que a sincronização vai gravar, sem tocar no banco.
 * me: { events, financial, clients, budgets } (listas completas da API)
 * crm: { clients, contracts, receivables } (como estão no CRM agora)
 */
export function planSync(me, crm, { replaced = [] } = {}) {
  const meClients = new Map(me.clients.map((c) => [str(c.id), c]));
  const sellers = new Map((me.budgets ?? []).map((b) => [str(b.id), str(b.vendedor)]));
  const finByEvent = new Map();
  for (const f of me.financial) {
    if (str(f.tipocobranca) && str(f.tipocobranca) !== 'Receita') continue;
    const k = str(f.idevento);
    if (!k || k === '0') continue;
    if (!finByEvent.has(k)) finByEvent.set(k, []);
    finByEvent.get(k).push(f);
  }

  const crmClients = [...crm.clients];
  const clientUpserts = new Map();
  const clientFor = (meId, fallbackName, phone) => {
    const raw = meClients.get(str(meId)) ?? { id: str(meId) || `ev-${norm(fallbackName)}`, nome: fallbackName, celular: phone };
    const mapped = mapClient(raw);
    const existing = clientUpserts.get(mapped.meId) ?? findExistingClient(mapped, crmClients);
    const merged = mergeClient(existing, mapped);
    if (!existing) crmClients.push(merged);
    else { const i = crmClients.indexOf(existing); if (i >= 0) crmClients[i] = merged; }
    if (!existing || !same(existing, merged)) clientUpserts.set(mapped.meId, merged);
    else clientUpserts.set(mapped.meId, existing);
    return merged;
  };

  let nextNumber = crm.contracts.reduce((m, c) => Math.max(m, c.number || 0), 0) + 1;
  const contractUpserts = [];
  const receivableUpserts = [];
  const receivableRemoves = [];
  const conflicts = [];
  const recById = new Map(crm.receivables.map((r) => [r.id, r]));

  for (const ev of me.events) {
    const client = clientFor(ev.idcliente, str(ev.nomeCliente) || 'Cliente sem nome', str(ev.celular));
    const fins = finByEvent.get(str(ev.id)) ?? [];
    let existing = crm.contracts.find((c) => c.meId === str(ev.id) || c.id === contractId(ev.id));
    // Contrato que já tinha sido criado à mão no CRM para o mesmo cliente e data: liga em vez de duplicar.
    if (!existing) existing = crm.contracts.find((c) => !c.meId && c.clientId === client.id && c.eventDate === isoDate(ev.dataevento));
    const manual = existing && !existing.id.startsWith('me-e-');
    const manualHasOwnInst = manual && (existing.installments ?? []).some((p) => !/^f\d+$/.test(p.id));
    const k = mapContract(ev, manualHasOwnInst ? [] : fins, { existing, clientId: client.id, number: existing?.number || nextNumber, seller: sellers.get(str(ev.idorcamento)) });
    if (!existing) nextNumber++;
    if (manualHasOwnInst) {
      conflicts.push(`${k.title} (${k.eventDate}): o contrato nº ${k.number} já tinha parcelas lançadas no CRM, então as do Me Eventos não foram copiadas.`);
      if (!same(existing, k)) contractUpserts.push(k);
      continue;
    }
    if (!existing || !same(existing, k)) contractUpserts.push(k);

    const keep = new Set();
    for (const f of fins) {
      const id = `${k.id}:${installmentId(f.id)}`;
      keep.add(id);
      const old = recById.get(id);
      const r = mapReceivable(f, k, old);
      if (!old || !same(old, r)) receivableUpserts.push(r);
    }
    // Parcela apagada no Me Eventos: some do CRM também (se ainda não foi recebida no CRM).
    for (const r of crm.receivables) {
      if (r.contractId === k.id && /:f\d+$/.test(r.id) && !keep.has(r.id) && (!r.paidAt || r.mePaid)) receivableRemoves.push(r.id);
    }
  }

  // Receitas da planilha de caixa que são o mesmo pagamento de uma parcela paga no Me Eventos.
  const paid = receivableUpserts.concat(crm.receivables.filter((r) => r.mePaid && !receivableUpserts.some((u) => u.id === r.id)))
    .filter((r) => r.paidAt && r.mePaid)
    .map((r) => ({ id: r.id, date: r.paidAt, amount: r.paidAmount ?? r.amount, name: crmClients.find((c) => c.id === r.clientId)?.name ?? '' }));
  const planilha = crm.receivables.filter((r) => r.id.startsWith('pl-r-') && r.paidAt)
    .map((r) => ({ id: r.id, date: r.paidAt, amount: r.paidAmount ?? r.amount, name: `${r.description} ${r.notes ?? ''}` }));
  // Pagamentos do Me Eventos que já "usaram" uma receita da planilha em sincronizações anteriores não entram de novo.
  const alreadyUsed = new Set(replaced.flatMap((x) => x.me));
  const matches = matchPlanilha(paid.filter((p) => !alreadyUsed.has(p.id)), planilha);
  const planilhaRemoves = [...matches.keys()];
  const replacedNext = [...replaced, ...[...matches].map(([pl, meR]) => ({ pl, me: meR }))];

  // Receitas da planilha a partir do primeiro pagamento do Me Eventos que não casaram: podem ser duplicadas.
  const firstMe = paid.reduce((m, p) => (p.date < m ? p.date : m), '9999');
  const leftovers = planilha.filter((r) => !matches.has(r.id) && r.date >= firstMe && paid.some((p) => sameName(p.name, r.name)))
    .map((r) => ({ id: r.id, date: r.date, amount: r.amount, name: r.name.split('\n')[0].slice(0, 80) }));

  return {
    clients: [...clientUpserts.values()].filter((c) => !crm.clients.some((x) => x.id === c.id && same(x, c))),
    contracts: contractUpserts,
    receivables: receivableUpserts,
    receivableRemoves,
    planilhaRemoves,
    replaced: replacedNext,
    leftovers,
    conflicts,
  };
}

// ---------------------------------------------------------------------------
// Orçamentos do Me Eventos → interessados no funil de vendas.
// ---------------------------------------------------------------------------
const SOURCES = { 'Anúncio Casamentos.com.br': 'Casamentos.com.br', 'Indicação de Cliente': 'Indicação de cliente', 'Indicação de Fornecedor/Parceiro': 'Indicação de parceiro', 'Já era Cliente': 'Já era cliente', Instagram: 'Instagram', Google: 'Google' };
const LEAD_TYPE = { 'Chá revelação/ bebê': 'Chá de Bebê', Feira: 'Corporativo', Congresso: 'Corporativo' };

function followText(t) {
  const v = str(t).replace(/ /g, ' ');
  if (!v) return '';
  if (/segue encaminhada\s*a nossa proposta/i.test(v)) return 'Proposta enviada por e-mail pelo Me Eventos.';
  if (/finalizado auto/i.test(v)) return 'Orçamento encerrado automaticamente no Me Eventos.';
  return v.replace(/\s+/g, ' ').trim().slice(0, 500);
}

/** Etapa do funil para um orçamento do Me Eventos. */
export function leadStage(b, today, hasEvent) {
  if (str(b.status) === 'Aprovado' || hasEvent) return { stage: 'Fechado' };
  if (str(b.status) === 'Finalizados') return { stage: 'Perdido', lostReason: /finalizado auto/i.test(str(b.lastFollowUp?.anotacoes)) ? 'Sem resposta' : 'Outro' };
  const ev = isoDate(b.dataevento);
  if (ev && ev < today) return { stage: 'Perdido', lostReason: 'Data do evento passou' };
  return { stage: 'Proposta enviada' };
}

export function mapLead(b, { today, contract }) {
  const st = leadStage(b, today, !!contract);
  const f = b.lastFollowUp;
  const note = f && followText(f.anotacoes);
  return {
    me: {
      name: str(b.nome) || str(b.nomeresponsavel) || 'Sem nome',
      phone: str(b.celular) || str(b.telefone),
      email: str(b.email) || undefined,
      eventType: eventType(LEAD_TYPE[str(b.tipoevento)] ?? b.tipoevento),
      eventDate: isoDate(b.dataevento) || undefined,
      guests: Number(b.numeroconvidados) || undefined,
      value: num(b.valorinicial) || undefined,
      source: SOURCES[str(b.comoconheceu)] ?? (str(b.comoconheceu) && str(b.comoconheceu) !== 'Não Informado' ? str(b.comoconheceu) : undefined),
      seller: str(b.vendedor) === 'Administrador' ? undefined : str(b.vendedor) || undefined,
      nextContact: st.stage === 'Proposta enviada' ? isoDate(b.dataretorno) || undefined : undefined,
      notes: str(b.observacoes) || undefined,
    },
    stage: st.stage,
    lostReason: st.lostReason,
    follow: note ? { id: 'me-follow', at: str(f.dataCadastro).replace(' ', 'T').slice(0, 16), by: str(f.usuario) || undefined, text: note } : undefined,
    createdAt: isoDate(str(f?.dataCadastro)) || isoDate(b.dataretorno) || today,
  };
}

/** Interessados a gravar. A etapa mudada à mão no CRM é mantida (a não ser que o Me Eventos diga que fechou). */
export function planLeads(budgets, crmLeads, contracts, today, clients = []) {
  const byId = new Map(crmLeads.map((l) => [l.id, l]));
  const byEvent = new Map(contracts.filter((c) => c.meId).map((c) => [c.meId, c]));
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  // Orçamento aprovado sem o nº do evento: acha o contrato pela data do evento e pelo nome.
  const byDateName = (b) => contracts.find((c) => c.eventDate === isoDate(b.dataevento) && c.status !== 'Cancelado'
    && (sameName(str(b.nome), `${c.title} ${clientName.get(c.clientId) ?? ''}`) || sameName(clientName.get(c.clientId) ?? '', str(b.nome))));
  const out = [];
  for (const b of budgets) {
    const id = `me-o-${b.id}`;
    const old = byId.get(id);
    const contract = (str(b.idevento) && str(b.idevento) !== '0' ? byEvent.get(str(b.idevento)) : undefined)
      ?? (str(b.status) === 'Aprovado' ? byDateName(b) : undefined);
    const m = mapLead(b, { today, contract });
    const snap = JSON.stringify([m.me, m.stage, m.follow?.text ?? '']);
    let lead;
    if (!old) {
      lead = { id, ...m.me, stage: m.stage, stageAt: today, lostReason: m.lostReason, history: m.follow ? [m.follow] : [], createdAt: m.createdAt, meId: str(b.id), meStage: m.stage, meSnap: snap };
    } else {
      if (old.meSnap === snap && (!contract || old.contractId === contract.id)) continue;
      const movedInCrm = old.meStage && old.stage !== old.meStage;
      const stage = movedInCrm && m.stage !== 'Fechado' ? old.stage : m.stage;
      const history = (old.history ?? []).filter((h) => h.id !== 'me-follow');
      if (m.follow) history.unshift(m.follow);
      lead = { ...old, ...Object.fromEntries(Object.entries(m.me).filter(([, v]) => v !== undefined)), stage,
        stageAt: stage !== old.stage ? today : old.stageAt, lostReason: stage === 'Perdido' ? old.lostReason ?? m.lostReason : undefined,
        history, meStage: m.stage, meSnap: snap };
    }
    if (contract) { lead.contractId = contract.id; lead.clientId = contract.clientId; }
    for (const k of Object.keys(lead)) if (lead[k] === undefined) delete lead[k];
    out.push(lead);
  }
  return out;
}

// ── Modelos de orçamento (Produtos e Serviços do Me Eventos) ────────────────────────────────────────────────

const ENTITIES = { nbsp: '\u00a0', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', ordf: 'ª', deg: '°', ndash: '–', mdash: '—', bull: '•', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', middot: '·', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ', szlig: 'ß' };
const ACCENTS = { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    if (ENTITIES[e]) return ENTITIES[e];
    const a = e.match(/^([a-z])(acute|grave|circ|tilde|uml)$/i);
    return a ? (a[1] + ACCENTS[a[2]]).normalize('NFC') : m;
  });
}

const LOW = 'a-zà-ÿº°0-9';
const UP = 'A-ZÀ-Þ';
/**
 * O Me Eventos devolve a descrição sem as tags HTML, então as linhas vêm grudadas
 * ("…buffet ou boloAr condicionado…"). Separa de novo: quebra onde uma minúscula encosta numa maiúscula,
 * e transforma o que vem depois de "Itens inclusos neste orçamento" numa lista com marcadores.
 */
export function cleanDescription(raw) {
  let s = decodeEntities(str(raw)).replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\r/g, '');
  s = s.replace(/[ \t]*(itens inclusos neste or[cç]amento)[ \t:]*/gi, '\n\n$1:\n');
  s = s.replace(new RegExp(`([${LOW})])(?=[${UP}(])`, 'g'), '$1\n');
  s = s.replace(new RegExp(`([^\\s\\-–])\\u00a0+(?=[${UP}])`, 'g'), '$1\n');
  s = s.replace(/ /g, ' ').replace(/[ \t]+/g, ' ');
  const lines = s.split('\n').map((l) => l.trim());
  const out = []; let list = false;
  for (const l of lines) {
    if (!l) { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
    if (/^itens inclusos/i.test(l)) { list = true; out.push('Itens inclusos neste orçamento:'); continue; }
    out.push(list && !/^[•\-–*]/.test(l) ? `• ${l}` : l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Lista de Produtos e Serviços do Me Eventos → modelos para o orçamento do CRM. */
export function mapCatalog(products) {
  return products
    .map((p) => ({ id: str(p.id), name: str(p.nome).replace(/ /g, ' ').replace(/\s+/g, ' '), price: num(p.valor), details: cleanDescription(p.descricao), category: str(p.id_cat) }))
    .filter((p) => p.name)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/**
 * Um orçamento do Me Eventos pode ter várias propostas. A API devolve os itens de todas juntos:
 * os da 1ª proposta vêm com idorcamento "0"; os das outras, com o nº do orçamento e a data em que foram feitas.
 * Separa em propostas e marca como principal a que bate com o valor do orçamento (ou a 1ª).
 */
export function mapBudgetProposals(items, catalog, value) {
  const groups = new Map();
  for (const it of items) {
    const key = str(it.idorcamento) === '0' || !str(it.idorcamento) ? '1' : `d${str(it.datacadastro).slice(0, 10)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const list = [...groups.entries()]
    .map(([key, its]) => ({ key, date: isoDate(its.map((i) => str(i.datacadastro)).sort()[0]), items: mapBudgetItems(its, catalog) }))
    .sort((a, b) => (a.key === '1' ? -1 : b.key === '1' ? 1 : a.date.localeCompare(b.date)))
    .map((p, i) => ({ ...p, label: `Proposta ${i + 1}`, total: num(p.items.reduce((s, x) => s + x.qty * x.price, 0)) }));
  const target = num(value);
  const main = list.find((p) => target && Math.abs(p.total - target) < 0.01) ?? list[0];
  return list.map((p) => ({ ...p, main: p === main }));
}

/** Itens de um orçamento do Me Eventos (/orders?idorcamento=…) → serviços do orçamento do CRM, com a descrição do modelo. */
export function mapBudgetItems(items, catalog) {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return [...items]
    .sort((a, b) => num(a.ordem) - num(b.ordem))
    .map((it) => {
      const p = byId.get(str(it.idproduto));
      const qty = num(it.quantidade) || 1;
      const days = num(it.ndias) || 1;
      const unit = num(it.valor) + num(it.valoradd);
      const disc = str(it.tipocalculo) === '%' ? unit * num(it.desconto) / 100 : num(it.desconto) / qty;
      return {
        id: `me-i-${str(it.id)}`,
        description: str(it.nome_produto) || p?.name || 'Serviço',
        qty: qty * days,
        price: Math.round((unit - disc) * 100) / 100,
        details: cleanDescription(it.descricao) || p?.details || '',
        meProductId: str(it.idproduto) || undefined,
      };
    });
}
