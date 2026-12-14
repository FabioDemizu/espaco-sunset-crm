export const ROLES = ['Comercial', 'Financeiro', 'Diretoria'] as const;
export type Role = (typeof ROLES)[number];

export const EVENT_TYPES = [
  'Casamento', 'Aniversário', '15 Anos', 'Formatura', 'Corporativo', 'Confraternização', 'Chá de Bebê', 'Batizado', 'Bodas', 'Outro',
] as const;

export const CONTRACT_STATUS = ['Orçamento', 'Enviado', 'Assinado', 'Realizado', 'Cancelado'] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];

export const PAY_METHODS = ['PIX', 'Boleto', 'Transferência', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Cheque'] as const;

export const PAYABLE_CATEGORIES = [
  'Buffet', 'Bebidas', 'Decoração', 'Som e Iluminação', 'Fotografia', 'Equipe / Diárias', 'Limpeza', 'Segurança',
  'Aluguel', 'Energia', 'Água', 'Internet / Telefone', 'Manutenção', 'Materiais / Compras', 'Impostos', 'Contabilidade', 'Salários',
  'Marketing', 'Retiradas / Empréstimos', 'Outros',
] as const;

export interface Client {
  id: string;
  kind: 'PF' | 'PJ';
  name: string;
  /** CPF ou CNPJ. */
  doc: string;
  rg?: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  /** Empresa (PJ): representante legal que assina o contrato. */
  repName?: string;
  repRg?: string;
  repCpf?: string;
  repAddress?: string;
  notes?: string;
  createdAt: string;
  /** Id do cliente no Me Eventos (quando veio de lá). */
  meId?: string;
}

export interface Supplier {
  id: string;
  name: string;
  doc?: string;
  category: string;
  phone?: string;
  email?: string;
  pix?: string;
  notes?: string;
}

export interface ContractItem {
  id: string; description: string; qty: number; price: number;
  /** Texto longo do que está incluso (sai no contrato). */
  details?: string;
}
export interface Installment { id: string; due: string; amount: number; description: string; method?: string }

export interface Contract {
  id: string;
  number: number;
  clientId: string;
  eventType: string;
  /** Nome do evento (ex.: "Casamento Ana & João"). */
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  guests: number;
  /** Duração contratada, em horas, a partir do horário do convite. */
  durationHours?: number;
  items: ContractItem[];
  discount: number;
  installments: Installment[];
  status: ContractStatus;
  /** Texto do contrato (modelo com campos {{…}}, ou só as cláusulas nos contratos antigos). */
  clauses: string;
  /** Data que sai na assinatura ("Limeira, 28 de outubro de 2026"). */
  contractDate?: string;
  notes?: string;
  seller?: string;
  /** Evento do Google Agenda que deu origem a este contrato. */
  googleUid?: string;
  createdAt: string;
  signedAt?: string;
  /** Id do evento no Me Eventos (quando veio de lá). */
  meId?: string;
  /** O Me Eventos marcou o evento como cancelado. */
  meCancelled?: boolean;
}

export interface Receivable {
  id: string;
  contractId?: string;
  clientId?: string;
  description: string;
  due: string;
  amount: number;
  method?: string;
  paidAt?: string;
  paidAmount?: number;
  notes?: string;
  /** Id da parcela no financeiro do Me Eventos (quando veio de lá). */
  meId?: string;
  /** O Me Eventos diz que esta parcela foi paga. */
  mePaid?: boolean;
}

export interface Payable {
  id: string;
  supplierId?: string;
  /** Favorecido digitado (quando não é um fornecedor cadastrado). */
  payee?: string;
  contractId?: string;
  category: string;
  description: string;
  due: string;
  amount: number;
  method?: string;
  paidAt?: string;
  paidAmount?: number;
  notes?: string;
}

export const APPOINTMENT_KINDS = ['Visita', 'Degustação', 'Reunião', 'Montagem', 'Fornecedor', 'Lembrete', 'Pessoal', 'Outro'] as const;

/** Compromisso da agenda (visita ao espaço, degustação, reunião, lembrete…). */
export interface Appointment {
  id: string;
  title: string;
  kind: string;
  date: string;
  /** Vazio = o dia inteiro. */
  start: string;
  end: string;
  clientId?: string;
  contractId?: string;
  /** Responsável (nome de quem vai cuidar). */
  assignee?: string;
  notes?: string;
  done?: boolean;
  createdBy?: string;
}

export const LEAD_STAGES = ['Novo', 'Em contato', 'Visita agendada', 'Proposta enviada', 'Negociação', 'Fechado', 'Perdido'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];
export const LEAD_SOURCES = ['Instagram', 'Google', 'Casamentos.com.br', 'Indicação de cliente', 'Indicação de parceiro', 'Já era cliente', 'WhatsApp', 'Site', 'Visita espontânea', 'Outro'] as const;
export const LOST_REASONS = ['Preço', 'Data indisponível', 'Fechou com outro espaço', 'Desistiu do evento', 'Sem resposta', 'Capacidade / estrutura', 'Data do evento passou', 'Outro'] as const;

export interface LeadNote { id: string; at: string; by?: string; text: string }

/** Interessado (orçamento) no funil de vendas. */
export interface Lead {
  id: string;
  name: string;
  phone: string;
  email?: string;
  eventType: string;
  eventDate?: string;
  guests?: number;
  /** Valor do orçamento/proposta. */
  value?: number;
  stage: LeadStage;
  /** Quando entrou na etapa atual. */
  stageAt?: string;
  source?: string;
  seller?: string;
  /** Próximo contato (follow-up). */
  nextContact?: string;
  lostReason?: string;
  notes?: string;
  history?: LeadNote[];
  clientId?: string;
  contractId?: string;
  createdAt: string;
  /** Id do orçamento no Me Eventos e a última etapa que a sincronização colocou. */
  meId?: string;
  meStage?: LeadStage;
  meSnap?: string;
  /** Excluído do funil (fica guardado para a sincronização do Me Eventos não trazer de volta). */
  deleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

export const STOCK_UNITS = ['unidade', 'pacote', 'fardo', 'rolo', 'frasco', 'litro', 'galão', 'caixa', 'kg'] as const;

/** Entrada (compra), retirada (uso) ou ajuste de contagem. */
export interface StockMove {
  id: string;
  type: 'entrada' | 'saida' | 'ajuste';
  date: string;
  /** Quantidade (no ajuste: a quantidade contada, que passa a ser o estoque). */
  qty: number;
  /** Valor unitário na data (compra: o que foi pago; retirada: o custo do item). */
  price?: number;
  /** Quem pegou / quem lançou. */
  by?: string;
  contractId?: string;
  note?: string;
}

/** Item do estoque (material de limpeza, descartáveis…). */
export interface StockItem {
  id: string;
  name: string;
  unit: string;
  /** Valor unitário atual (o da última compra). */
  price: number;
  /** Avisa quando o estoque chegar nesta quantidade. */
  min: number;
  moves: StockMove[];
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  section: string;
  text: string;
  done?: boolean;
  doneBy?: string;
  doneAt?: string;
  note?: string;
  /** Item acrescentado só neste evento (não veio do modelo). */
  extra?: boolean;
}

/** Checklist de um evento (um por contrato; id = "ck-" + id do contrato). */
export interface Checklist {
  id: string;
  contractId: string;
  items: ChecklistItem[];
  notes?: string;
  createdAt: string;
}

export const QUOTE_STATUS = ['Rascunho', 'Enviado', 'Aprovado', 'Recusado'] as const;
export type QuoteStatus = (typeof QUOTE_STATUS)[number];

/** Orçamento (proposta) para um interessado ou cliente. */
export interface Quote {
  id: string;
  number: number;
  status: QuoteStatus;
  leadId?: string;
  clientId?: string;
  /** Para quem é (nome, WhatsApp, e-mail): pode ainda não ser cliente cadastrado. */
  name: string;
  phone: string;
  email?: string;
  eventType: string;
  eventDate?: string;
  startTime?: string;
  durationHours?: number;
  guests?: number;
  items: ContractItem[];
  discount: number;
  /** Condições de pagamento (saem na proposta). */
  terms: string;
  validUntil: string;
  notes?: string;
  seller?: string;
  contractId?: string;
  createdAt: string;
  sentAt?: string;
}

export const SERVICE_KINDS = ['Serviço', 'Produto'] as const;
/** Serviço ou produto que entra nos orçamentos (modelo com valor e o que está incluso). */
export interface Service {
  id: string;
  name: string;
  kind: (typeof SERVICE_KINDS)[number];
  price: number;
  /** O que está incluso (sai na proposta). */
  details: string;
  /** Tipo de evento a que se aplica (vazio = qualquer). */
  eventType?: string;
  /** Aparece na lista de modelos do orçamento. */
  active: boolean;
  /** Produto/serviço do Me Eventos de onde veio. */
  meId?: string;
  /** Excluído na tela (fica guardado para o Me Eventos não trazer de novo). */
  deleted?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Company {
  name: string;
  legalName: string;
  cnpj: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  pix: string;
  /** Representante legal da empresa (assina como LOCADORA). */
  repName: string;
  repRg: string;
  repCpf: string;
  /** Dados bancários / PIX que saem no contrato. */
  paymentInfo: string;
  /** Cláusulas padrão (modelo antigo, sem campos). */
  clauses: string;
  /** Modelo do contrato com campos {{…}} que o sistema preenche. */
  contractTemplate: string;
  /** Modelo do checklist de evento: "# Fase" e uma tarefa por linha. */
  checklistTemplate: string;
  /** Condições de pagamento que já vêm preenchidas no orçamento. */
  quoteTerms: string;
  /** Validade do orçamento, em dias (texto, ex.: "15"). */
  quoteValidity: string;
}

export interface Data {
  clients: Client[];
  suppliers: Supplier[];
  contracts: Contract[];
  receivables: Receivable[];
  payables: Payable[];
  appointments: Appointment[];
  leads: Lead[];
  stock: StockItem[];
  checklists: Checklist[];
  quotes: Quote[];
  services: Service[];
  company: Company;
}

export type Table = 'clients' | 'suppliers' | 'contracts' | 'receivables' | 'payables' | 'appointments' | 'leads' | 'stock' | 'checklists' | 'quotes' | 'services';
export const TABLES: Table[] = ['clients', 'suppliers', 'contracts', 'receivables', 'payables', 'appointments', 'leads', 'stock', 'checklists', 'quotes', 'services'];

export type DueStatus = 'Pago' | 'Vencido' | 'Vence hoje' | 'A vencer';

/** Agenda do Google ligada ao CRM (endereço secreto iCal; só a Diretoria vê o endereço). */
export interface GoogleCalendar { id: string; name: string; color: string; url: string }

export interface GoogleEvent {
  uid: string;
  calendarId: string;
  title: string;
  date: string;
  endDate: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  description: string;
}
