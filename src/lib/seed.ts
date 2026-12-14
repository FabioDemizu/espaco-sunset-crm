import type { Company, Data } from './types';
import { DEFAULT_TEMPLATE } from './contractTemplate';

/** Modelo padrão do checklist de evento ("# Fase" e uma tarefa por linha). */
export const DEFAULT_CHECKLIST = `# Antes do evento (semana)
Contrato assinado e parcelas em dia
Confirmar número de convidados com o cliente
Confirmar horários: chegada dos fornecedores, início e término
Lista de fornecedores com telefone (buffet, DJ, decoração, foto)
Conferir estoque de limpeza e descartáveis
Escalar equipe (recepção, segurança, limpeza)

# Dia do evento · montagem
Limpeza geral do salão, área externa e banheiros
Banheiros abastecidos (papel higiênico, papel toalha, sabonete)
Lixeiras com saco de lixo
Ar-condicionado e ventiladores testados
Iluminação e tomadas testadas
Gerador / quadro de energia conferidos
Mesas e cadeiras conferidas
Portão e estacionamento liberados
Receber os fornecedores e mostrar pontos de energia e água

# Durante o evento
Reposição dos banheiros
Conferir consumo do frigobar e extras
Controle do horário de término (hora adicional?)

# Pós-evento
Vistoria do espaço (danos, quebras)
Recolher pertences esquecidos
Limpeza pós-evento
Desligar luzes e ar, trancar portas e portão
Lançar extras e multas (hora adicional, danos)
Lançar no Estoque o material usado`;
import { plusDaysISO, todayISO } from './format';

export const DEFAULT_CLAUSES = `1. DO OBJETO
O presente contrato tem por objeto a locação do espaço e a prestação dos serviços descritos neste instrumento, para a realização do evento na data e horário indicados.

2. DO PAGAMENTO
O CONTRATANTE pagará o valor total acordado conforme as parcelas e vencimentos descritos neste contrato. O atraso no pagamento de qualquer parcela implicará multa de 2% (dois por cento) e juros de 1% (um por cento) ao mês.

3. DA RESERVA DA DATA
A data do evento somente será considerada reservada após a assinatura deste contrato e o pagamento da primeira parcela (sinal).

4. DO CANCELAMENTO
Em caso de cancelamento pelo CONTRATANTE, os valores pagos a título de sinal não serão devolvidos. Cancelamentos com menos de 60 (sessenta) dias da data do evento implicarão o pagamento de 50% (cinquenta por cento) do valor total do contrato.

5. DO HORÁRIO
O evento deverá respeitar o horário contratado. Horas excedentes, se autorizadas pela CONTRATADA, serão cobradas à parte.

6. DA CONSERVAÇÃO DO ESPAÇO
O CONTRATANTE se responsabiliza por danos causados ao espaço, mobiliário e equipamentos por si ou por seus convidados e fornecedores.

7. DOS FORNECEDORES EXTERNOS
Fornecedores contratados diretamente pelo CONTRATANTE deverão respeitar as normas do espaço e os horários de montagem e desmontagem informados pela CONTRATADA.

8. DO FORO
Fica eleito o foro da comarca da sede da CONTRATADA para dirimir quaisquer dúvidas oriundas deste contrato.`;

export const DEFAULT_PAYMENT_INFO = `PAGAMENTO ATRAVÉS DO PIX
AG 0020 CONTA: 802492-5 CÁSSIO ROBERTO DE PÁDUA
CHAVE PIX - TELEFONE: 19981093350`;

export const DEFAULT_COMPANY: Company = {
  name: 'Espaço Sunset',
  legalName: 'DMC EVENTOS SOCIAIS E CORPORATIVOS LTDA',
  cnpj: '43.848.934/0001-90',
  address: 'Via Caminho da Servidão, com acesso pela Via Martin Lutero, km 0+300, Bairro dos Pires, CEP 13.486-852',
  city: 'Limeira - SP',
  phone: '',
  email: '',
  pix: '19981093350',
  repName: 'Cássio Roberto de Pádua',
  repRg: '19 147 855 06 SSP/SP',
  repCpf: '103 843 198 07',
  paymentInfo: DEFAULT_PAYMENT_INFO,
  clauses: DEFAULT_CLAUSES,
  contractTemplate: DEFAULT_TEMPLATE,
  checklistTemplate: DEFAULT_CHECKLIST,
  quoteTerms: 'Reserva da data com sinal de 30% na assinatura do contrato. Saldo parcelado em até 10 vezes, com a última parcela até 30 dias antes do evento. Pagamento por PIX, transferência ou boleto.',
  quoteValidity: '15',
};

/** Razão social provisória das primeiras versões (troca pela verdadeira). */
const OLD_LEGAL_NAME = 'Espaço Sunset Eventos';

/** Junta o que foi salvo com o padrão: campo salvo vazio usa o valor padrão. */
export function withCompanyDefaults(saved?: Partial<Company> | null): Company {
  const out = { ...DEFAULT_COMPANY };
  for (const [key, v] of Object.entries(saved ?? {})) if (typeof v === 'string' && v.trim() && !(key === 'legalName' && v === OLD_LEGAL_NAME)) (out as Record<string, string>)[key] = v;
  return out;
}

/** Dados de exemplo para o modo de teste (sem Supabase). */
/** Itens que já vêm cadastrados no estoque (quantidade e valor ficam para preencher). */
export const DEFAULT_STOCK: { name: string; unit: string }[] = [
  { name: 'Papel toalha (papel de mão)', unit: 'fardo' },
  { name: 'Papel higiênico', unit: 'fardo' },
  { name: 'Sabonete líquido', unit: 'galão' },
  { name: 'Multiuso', unit: 'frasco' },
  { name: 'Detergente', unit: 'frasco' },
  { name: 'Saco de lixo', unit: 'pacote' },
  { name: 'Álcool 70%', unit: 'litro' },
];

export function demoData(): Data {
  const d = plusDaysISO;
  return {
    company: DEFAULT_COMPANY,
    clients: [
      { id: 'c1', kind: 'PF', name: 'Ana Beatriz Lima', doc: '123.456.789-00', phone: '(11) 98888-1111', email: 'ana@email.com', address: 'Rua das Flores, 100', city: 'São Paulo/SP', createdAt: todayISO() },
      { id: 'c2', kind: 'PJ', name: 'Tech Solutions Ltda', doc: '12.345.678/0001-90', phone: '(11) 3333-2222', email: 'eventos@techsolutions.com', address: 'Av. Paulista, 1000', city: 'São Paulo/SP', createdAt: todayISO() },
    ],
    suppliers: [
      { id: 's1', name: 'Buffet Sabor & Arte', category: 'Buffet', phone: '(11) 97777-0000' },
      { id: 's2', name: 'DJ Marcelo Som', category: 'Som e Iluminação', phone: '(11) 96666-0000' },
    ],
    contracts: [
      {
        id: 'k1', number: 1, clientId: 'c1', eventType: 'Casamento', title: 'Casamento Ana & Pedro', eventDate: d(45), startTime: '19:00', endTime: '03:00', guests: 180,
        items: [{ id: 'i1', description: 'Locação do espaço (8 horas)', qty: 1, price: 18000 }, { id: 'i2', description: 'Decoração completa', qty: 1, price: 7000 }],
        discount: 1000, status: 'Assinado', clauses: DEFAULT_TEMPLATE, createdAt: d(-20), signedAt: d(-18),
        installments: [
          { id: 'p1', description: 'Sinal', due: d(-18), amount: 8000 },
          { id: 'p2', description: 'Parcela 2', due: d(10), amount: 8000 },
          { id: 'p3', description: 'Parcela 3', due: d(40), amount: 8000 },
        ],
      },
      {
        id: 'k2', number: 2, clientId: 'c2', eventType: 'Confraternização', title: 'Confraternização de fim de ano', eventDate: d(12), startTime: '20:00', endTime: '01:00', guests: 120,
        items: [{ id: 'i3', description: 'Locação do espaço (5 horas)', qty: 1, price: 12000 }],
        discount: 0, status: 'Enviado', clauses: DEFAULT_TEMPLATE, createdAt: d(-3), installments: [{ id: 'p4', description: 'Pagamento único', due: d(5), amount: 12000 }],
      },
    ],
    receivables: [
      { id: 'k1:p1', contractId: 'k1', clientId: 'c1', description: 'Contrato nº 1 · Sinal', due: d(-18), amount: 8000, paidAt: d(-18), paidAmount: 8000, method: 'PIX' },
      { id: 'k1:p2', contractId: 'k1', clientId: 'c1', description: 'Contrato nº 1 · Parcela 2', due: d(10), amount: 8000 },
      { id: 'k1:p3', contractId: 'k1', clientId: 'c1', description: 'Contrato nº 1 · Parcela 3', due: d(40), amount: 8000 },
    ],
    appointments: [
      { id: 'a1', title: 'Visita ao espaço · casal Souza', kind: 'Visita', date: d(2), start: '15:00', end: '16:00', assignee: 'Comercial Sunset' },
      { id: 'a2', title: 'Degustação buffet · Ana & Pedro', kind: 'Degustação', date: d(6), start: '19:00', end: '21:00', clientId: 'c1', contractId: 'k1' },
      { id: 'a3', title: 'Revisar extintores', kind: 'Lembrete', date: d(0), start: '', end: '' },
    ],
    checklists: [],
    services: [
      { id: 'sv1', name: '2027 LOCAÇÃO CASAMENTO ESPAÇO SUNSET (SÁBADO)', kind: 'Serviço', price: 16600, eventType: 'Casamento', active: true, createdAt: d(-60),
        details: 'Espaço Sunset Festas & Eventos - Salões integrados à natureza, climatizados. Capacidade para até 400 pessoas.\n\nItens inclusos neste orçamento:\n• Salões climatizados\n• Espaço da noiva e suíte para noivo\n• Área para cerimônia ao ar livre\n• Mesas e cadeiras Tiffany\n• Estacionamento próprio (até 95 carros)\n• Duração: 7 horas' },
      { id: 'sv2', name: '2027 LOCAÇÃO CASAMENTO ESPAÇO SUNSET (SEXTA)', kind: 'Serviço', price: 14800, eventType: 'Casamento', active: true, createdAt: d(-60),
        details: 'Itens inclusos neste orçamento:\n• Salões climatizados\n• Espaço da noiva e suíte para noivo\n• Duração: 7 horas' },
      { id: 'sv3', name: '2027 LOCAÇÃO DEBUTANTE ESPAÇO SUNSET (SÁBADO)', kind: 'Serviço', price: 16600, eventType: '15 Anos', active: true, createdAt: d(-60), details: 'Itens inclusos neste orçamento:\n• Salões climatizados\n• Espaço da debutante\n• Duração: 6 horas' },
      { id: 'sv4', name: 'GERADOR EM STAND-BY 2027', kind: 'Produto', price: 1600, active: true, createdAt: d(-60), details: '' },
      { id: 'sv5', name: 'Hora adicional', kind: 'Serviço', price: 1500, active: true, createdAt: d(-60), details: '' },
    ],
    quotes: [
      { id: 'q1', number: 1, status: 'Enviado', leadId: 'l4', name: 'Marcos & Paula', phone: '(19) 99777-8899', eventType: 'Casamento', eventDate: d(300), startTime: '17:00', durationHours: 6, guests: 180,
        items: [{ id: 'qi1', description: 'Locação do espaço (6 horas)', qty: 1, price: 18000, details: 'Salão, área externa, mesas e cadeiras, estacionamento e equipe de apoio.' }, { id: 'qi2', description: 'Hora adicional', qty: 1, price: 1500, details: '' }, { id: 'qi3', description: 'Gerador', qty: 1, price: 1500, details: '' }],
        discount: 0, terms: 'Reserva da data com sinal de 30% na assinatura do contrato. Saldo parcelado em até 10 vezes, com a última parcela até 30 dias antes do evento.', validUntil: d(10), seller: 'Comercial Sunset', createdAt: d(-5), sentAt: d(-5) },
    ],
    stock: DEFAULT_STOCK.map((it, i) => ({
      ...it, id: `st${i}`, createdAt: d(-30), price: [32, 45, 18, 12, 3.5, 25, 14][i], min: [2, 2, 2, 2, 5, 2, 2][i],
      moves: [
        { id: `st${i}a`, type: 'entrada' as const, date: d(-30), qty: [6, 4, 5, 6, 12, 5, 4][i], price: [32, 45, 18, 12, 3.5, 25, 14][i], by: 'Diretoria Sunset', note: 'Contagem inicial' },
        { id: `st${i}b`, type: 'saida' as const, date: d(-4), qty: [3, 2, 2, 3, 6, 2, 1][i], price: [32, 45, 18, 12, 3.5, 25, 14][i], by: 'Equipe de limpeza', contractId: 'k1' },
      ],
    })),
    leads: [
      { id: 'l1', name: 'Juliana Prado', phone: '(19) 99111-2233', eventType: 'Casamento', eventDate: d(240), guests: 150, value: 18500, stage: 'Novo', stageAt: d(-1), source: 'Instagram', seller: 'Comercial Sunset', nextContact: d(0), createdAt: d(-1), history: [] },
      { id: 'l2', name: 'Família Rocha (15 anos da Bia)', phone: '(19) 98222-4455', eventType: '15 Anos', eventDate: d(150), guests: 120, value: 14200, stage: 'Visita agendada', stageAt: d(-3), source: 'Indicação de cliente', seller: 'Comercial Sunset', nextContact: d(2), createdAt: d(-10),
        history: [{ id: 'h1', at: `${d(-3)}T10:00`, by: 'Comercial Sunset', text: 'Pediu para conhecer o espaço no sábado.' }] },
      { id: 'l3', name: 'Tech Limeira Ltda', phone: '(19) 3444-5566', email: 'eventos@techlimeira.com.br', eventType: 'Confraternização', eventDate: d(20), guests: 200, value: 22000, stage: 'Proposta enviada', stageAt: d(-6), source: 'Google', seller: 'Comercial Sunset', nextContact: d(-1), createdAt: d(-15), history: [] },
      { id: 'l4', name: 'Marcos & Paula', phone: '(19) 99777-8899', eventType: 'Casamento', eventDate: d(300), guests: 180, value: 21000, stage: 'Negociação', stageAt: d(-2), source: 'Casamentos.com.br', seller: 'Comercial Sunset', nextContact: d(1), createdAt: d(-30), history: [] },
      { id: 'l5', name: 'Renata Alves', phone: '(19) 99666-1122', eventType: 'Aniversário', eventDate: d(60), guests: 80, value: 7500, stage: 'Perdido', stageAt: d(-5), lostReason: 'Preço', source: 'Instagram', createdAt: d(-40), history: [] },
    ],
    payables: [
      { id: 'pg1', supplierId: 's1', contractId: 'k1', category: 'Buffet', description: 'Buffet casamento Ana & Pedro (sinal)', due: d(3), amount: 6000 },
      { id: 'pg2', payee: 'Companhia de Energia', category: 'Energia', description: 'Conta de luz', due: d(-2), amount: 1450 },
      { id: 'pg3', supplierId: 's2', contractId: 'k1', category: 'Som e Iluminação', description: 'DJ casamento', due: d(45), amount: 2500 },
    ],
  };
}
