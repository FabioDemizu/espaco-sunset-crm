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
  'Aluguel', 'Energia', 'Água', 'Internet / Telefone', 'Manutenção', 'Impostos', 'Salários', 'Marketing', 'Outros',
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
  notes?: string;
  createdAt: string;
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

export interface ContractItem { id: string; description: string; qty: number; price: number }
export interface Installment { id: string; due: string; amount: number; description: string }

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
  items: ContractItem[];
  discount: number;
  installments: Installment[];
  status: ContractStatus;
  clauses: string;
  notes?: string;
  seller?: string;
  /** Evento do Google Agenda que deu origem a este contrato. */
  googleUid?: string;
  createdAt: string;
  signedAt?: string;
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

export interface Company {
  name: string;
  legalName: string;
  cnpj: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  pix: string;
  /** Cláusulas padrão que entram em todo contrato novo. */
  clauses: string;
}

export interface Data {
  clients: Client[];
  suppliers: Supplier[];
  contracts: Contract[];
  receivables: Receivable[];
  payables: Payable[];
  appointments: Appointment[];
  company: Company;
}

export type Table = 'clients' | 'suppliers' | 'contracts' | 'receivables' | 'payables' | 'appointments';
export const TABLES: Table[] = ['clients', 'suppliers', 'contracts', 'receivables', 'payables', 'appointments'];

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
