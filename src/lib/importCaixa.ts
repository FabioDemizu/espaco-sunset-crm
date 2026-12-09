/**
 * Importa a planilha de caixa "SUNSET - DESPESA" (uma aba de RECEITA e uma de DESPESA por mês).
 * Cada linha vira uma conta já paga/recebida no CRM. Os ids saem do conteúdo da linha,
 * então importar de novo a mesma planilha não duplica nada: só entram as linhas novas.
 */

import type { Client, Payable, Receivable } from './types';

export type Cell = string | number | boolean | Date | null | undefined;
export interface SheetData { sheet: string; data: Cell[][] }

export interface CaixaEntry {
  id: string;
  tipo: 'receita' | 'despesa';
  date: string; // AAAA-MM-DD
  amount: number;
  name: string;
  sheet: string;
  row: number; // linha na planilha (1 = cabeçalho)
  category: string; // só despesas
  /** Data do evento citada no texto ("EVENTO 21.08.2027"), se houver. */
  eventDate?: string;
  /** Avisos (data sem dia, valor estranho…) para conferir. */
  warn?: string;
}

export interface SheetSummary { sheet: string; tipo: 'receita' | 'despesa'; month: string; count: number; total: number; sheetTotal?: number }

const MONTHS: Record<string, number> = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, ABRIL: 4, MAI: 5, MAIO: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const pad = (n: number) => String(n).padStart(2, '0');

/** "JUL26 - DESPESA", "SET/25 - RECEITAS", "DESPESA AGO MENSAL 2025" → tipo, ano e mês. */
export function sheetInfo(name: string): { tipo: 'receita' | 'despesa'; year: number; month: number } | null {
  const n = norm(name);
  if (/RESULTADO/.test(n)) return null;
  const tipo = /RECEIT/.test(n) ? 'receita' : /DESPES/.test(n) ? 'despesa' : null;
  if (!tipo) return null;
  const m = n.match(/\b(JAN|FEV|MAR|ABRIL|ABR|MAIO|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\s*\/?\s*(\d{2}(?:\d{2})?)?\b/);
  if (!m) return null;
  let year = m[2] ? Number(m[2]) : Number((n.match(/\b(20\d{2})\b/) ?? [])[1]);
  if (!year) return null;
  if (year < 100) year += 2000;
  return { tipo, year, month: MONTHS[m[1]] };
}

/** "R$ 2.320,00", "R$ 6.300", 945, "1.700" → número. */
export function parseMoney(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v !== 0 ? Math.round(v * 100) / 100 : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/R?\$|\s/g, ''); // "R$ 1.000", "$2.533,32"
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  // O último "." ou "," seguido de 1 ou 2 dígitos no fim é o separador dos centavos; os outros são de milhar.
  // 1.004,55 · 2.739.00 · 2,739,00 · 6.300 (= 6300) · 945
  const m = s.match(/^(.*)[.,](\d{1,2})$/);
  const n = m ? Number(`${m[1].replace(/[.,]/g, '')}.${m[2]}`) : Number(s.replace(/[.,]/g, ''));
  return Number.isFinite(n) && n !== 0 ? Math.round(n * 100) / 100 : null;
}

/** Datas digitadas de vários jeitos: 03/07/2026, 03.07, 03;06, 1/12, 05.09.26, "31/10 (pediu pra antecipar)". */
export function parseDate(v: Cell, sheetYear: number, sheetMonth: number): { date: string; warn?: string } | null {
  const fit = (d: number, m: number, y?: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    let year = y ?? sheetYear;
    if (y === undefined) { if (m - sheetMonth > 6) year -= 1; else if (sheetMonth - m > 6) year += 1; }
    if (year < 100) year += 2000;
    const last = new Date(year, m, 0).getDate();
    return `${year}-${pad(m)}-${pad(Math.min(d, last))}`;
  };
  // Data de verdade (célula de data): se cair longe do mês da aba, é erro de digitação no ano/mês.
  const checked = (y: number, m: number, d: number) => {
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    if (Math.abs((y * 12 + m) - (sheetYear * 12 + sheetMonth)) <= 2) return { date: iso };
    const fixed = fit(d, sheetMonth, sheetYear)!;
    return { date: fixed, warn: `data na planilha ${pad(d)}/${pad(m)}/${y}, longe do mês da aba; usei ${fixed.split('-').reverse().join('/')}` };
  };
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // datas da planilha vêm à meia-noite UTC
    return checked(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) { // nº de série do Excel
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return checked(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  if (typeof v === 'string') {
    const m = v.match(/(\d{1,2})\s*[/.;,-]\s*(\d{1,2})(?:\s*[/.;,-]\s*(\d{2,4}))?/);
    if (m) {
      const date = fit(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
      if (date) {
        const [y, mo, d] = date.split('-').map(Number);
        const r = checked(y, mo, d);
        return r.warn ? r : { date, warn: /[a-z]/i.test(v) ? `data na planilha: "${v.trim()}"` : undefined };
      }
    }
  }
  return null;
}

/** "EVENTO 21.08.2027", "evento dia 21.03.26", "EVENTO 28/11/2026" → AAAA-MM-DD. */
export function eventDateOf(text: string): string | undefined {
  const m = norm(text).match(/(?:EVENTO|NOIVA|DATA|DIA)[^0-9]{0,12}(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{2,4})/);
  if (!m) return undefined;
  let y = Number(m[3]); if (y < 100) y += 2000;
  const d = Number(m[1]), mo = Number(m[2]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2020 || y > 2040) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** Categoria da despesa pelo texto. */
export function guessCategory(name: string): string {
  const n = norm(name);
  const rules: [RegExp, string][] = [
    [/RETIRADA|PESSOAL|EMPRESTIMO|DEVOLUCAO EMPREST|PRO.?LABORE/, 'Retiradas / Empréstimos'],
    [/SALARIO|QUINZENA|PAGAMENTO (ISABELLE|LORRAYNI)|FERIAS|DECIMO/, 'Salários'],
    [/RINCON|SEGURAN/, 'Segurança'],
    [/CONTABIL/, 'Contabilidade'],
    [/BRUNA (CALENHAM )?QUINTANA|\bGOOGLE\b.*SALDO|SALDO.*\bGOOGLE\b|EGEA|COMUNICACAO VISUAL|GRAFICA|INDICACAO|VIDEO ?MAKER|NICOL+AS|TRAGEGO|GRAVACAO DE CONTEUDO|\b10K\b/, 'Marketing'],
    [/GERENTE|GERETE|STORY|STOYMAKER|EMERSON|BEATRIZ ACOSTA|FREELA|GARCOM|RECEPCAO|BANHEIRISTA|VASSOURINHA|DIARIA/, 'Equipe / Diárias'],
    [/LAVANDERIA|LIMPEZA|CASA LIMPA|\bMELO\b|PRODUTOS DE LIMPEZA|PAPEL INTERFOLHA/, 'Limpeza'],
    [/TRAFEGO|\bADS\b|FACEBOOK|\bMETA\b|GOOGLE ADS|SALDO GOOGLE|ECOMIDIA|MARKETING|AGENCIA|CAPELLI|CASAMENTOS\.COM|ANUNCIO|INSTAGRAM/, 'Marketing'],
    [/\bDAS\b|SIMPLES|IMPOSTO|SEFAZ|DARE|MINISTERIO|PREF.*(TAXA|IMP)|RECEITA FEDERAL|TRIBUNAL|CERTIFICADO DIGITAL/, 'Impostos'],
    [/INTERNET|TELEFON|ARMAZENAMENTO|L G COSTA|GOOGLE ONE|PLATAFORMA|ME ?EVENTOS|SISTEMA/, 'Internet / Telefone'],
    [/ENERGIA|CPFL|LUZ\b|ELEKTRO/, 'Energia'],
    [/AGUA|SAAE|ODEBRECHT|BRK/, 'Água'],
    [/MERCADO LIVRE|SHOPPE|SHOPEE|AMAZON|MAGAZINE|SACOLA/, 'Materiais / Compras'],
    [/MANUTEN|PEDREIRO|TINTA|PISCINA|JARDIN|VARDAO|MADEIRA|CLIMATIZ|CAMERA|ROTEADOR|PORTAO|PORTAS|GESSO|EXAUSTOR|TERRAPLANAGEM|REGINALDO|ARIEL|MARCIO JOSE|WAP|MANGUEIRA|ELETRIC|ENCANAD|\bGAS\b|REPARO|CONSERTO|CHAVE|GELADEIRA/, 'Manutenção'],
    [/DECORA|FLOR|TOPO BOLO|ESTOF/, 'Decoração'],
    [/BUFFET/, 'Buffet'],
    [/BEBIDA|CERVEJA|CHOPP|GELO/, 'Bebidas'],
    [/FOTO/, 'Fotografia'],
    [/\bSOM\b|ILUMINA|DJ\b/, 'Som e Iluminação'],
    [/ALUGUEL/, 'Aluguel'],
  ];
  for (const [re, cat] of rules) if (re.test(n)) return cat;
  return 'Outros';
}

/** Hash curto e estável (FNV-1a) para montar ids. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Acha as colunas DATA / VALOR / NOME no cabeçalho (a ordem muda entre as abas). */
function findHeader(data: Cell[][]) {
  for (let r = 0; r < Math.min(data.length, 6); r++) {
    const row = data[r].map((c) => norm(String(c ?? '')).trim());
    const date = row.findIndex((c) => c === 'DATA');
    const value = row.findIndex((c) => c === 'VALOR');
    const name = row.findIndex((c) => c === 'NOME');
    if (date >= 0 && value >= 0 && name >= 0) {
      const total = row.findIndex((c) => /TOTAL/.test(c));
      return { r, date, value, name, total };
    }
  }
  // Abas sem cabeçalho (ex.: "DESPESA AGO MENSAL 2025"): NOME | DATA | VALOR
  return { r: -1, date: 1, value: 2, name: 0, total: 3 };
}

export interface CaixaProblem { sheet: string; row: number; text: string }

export function parseCaixa(sheets: SheetData[]): { entries: CaixaEntry[]; summary: SheetSummary[]; skipped: string[]; problems: CaixaProblem[] } {
  const entries: CaixaEntry[] = [];
  const summary: SheetSummary[] = [];
  const skipped: string[] = [];
  const problems: CaixaProblem[] = [];
  const seen = new Map<string, number>();

  for (const { sheet, data } of sheets) {
    const info = sheetInfo(sheet);
    if (!info) { if (data.some((r) => r.some((c) => c !== null && c !== undefined && c !== ''))) skipped.push(sheet); continue; }
    const h = findHeader(data);
    let count = 0, total = 0, sheetTotal: number | undefined;
    // Total escrito na própria aba (coluna "TOTAL …"): o primeiro número dela.
    if (h.total >= 0) for (let r = Math.max(0, h.r); r < data.length; r++) { const n = parseMoney(data[r][h.total]); if (n !== null) { sheetTotal = n; break; } }

    for (let r = h.r + 1; r < data.length; r++) {
      const row = data[r];
      const amount = parseMoney(row[h.value]);
      const name = String(row[h.name] ?? '').replace(/\s+/g, ' ').trim();
      if (amount === null || !name) {
        const raw = row[h.value];
        // linha com texto e valor que não deu para ler: avisa em vez de sumir com ela
        if (name && raw !== null && raw !== undefined && String(raw).trim() && !/TOTAL/i.test(String(raw))) problems.push({ sheet, row: r + 1, text: `${name}: valor "${String(raw)}" não reconhecido` });
        continue;
      }
      const pd = parseDate(row[h.date], info.year, info.month);
      const date = pd?.date ?? `${info.year}-${pad(info.month)}-01`;
      const warn = pd ? pd.warn : `sem data na planilha (${String(row[h.date] ?? 'vazio')}); usei o dia 1º do mês`;
      const key = `${info.tipo}|${date}|${amount.toFixed(2)}|${norm(name)}`;
      const n = (seen.get(key) ?? 0) + 1; seen.set(key, n); // linhas idênticas (2 parcelas iguais no mesmo dia)
      entries.push({
        id: `pl-${info.tipo === 'receita' ? 'r' : 'd'}-${hash(key)}${n > 1 ? `-${n}` : ''}`,
        tipo: info.tipo, date, amount, name, sheet, row: r + 1,
        category: info.tipo === 'despesa' ? guessCategory(name) : '',
        eventDate: eventDateOf(name), warn,
      });
      count++; total += amount;
    }
    summary.push({ sheet, tipo: info.tipo, month: `${info.year}-${pad(info.month)}`, count, total: Math.round(total * 100) / 100, sheetTotal });
  }
  return { entries, summary, skipped, problems };
}

// ---------------------------------------------------------------- linhas → contas do CRM

/** "THAINA JULIA SANTOS - EVENTO 12.09…" → "THAINA JULIA SANTOS" (quem pagou/recebeu). */
export function whoOf(name: string) {
  return name.split(/\s+[-–(]\s*|\s*\(|\s+REF\b/i)[0].trim();
}

/** Liga a receita ao cliente cadastrado quando o nome bate. */
function matchClient(name: string, clients: Client[]) {
  const who = norm(whoOf(name)).replace(/[^A-Z ]/g, '').trim();
  if (who.split(' ').length < 2) return undefined;
  return clients.find((c) => { const n = norm(c.name).replace(/[^A-Z ]/g, '').trim(); return n === who || n.startsWith(`${who} `) || who.startsWith(`${n} `); });
}

export function toRecords(entries: CaixaEntry[], clients: Client[]) {
  const receivables: Receivable[] = [];
  const payables: Payable[] = [];
  for (const e of entries) {
    const notes = [`Importado da planilha de caixa (aba ${e.sheet}, linha ${e.row}).`, e.eventDate && `Evento em ${e.eventDate.split('-').reverse().join('/')}.`, e.warn && `Conferir: ${e.warn}.`]
      .filter(Boolean).join(' ');
    if (e.tipo === 'receita') {
      receivables.push({ id: e.id, clientId: matchClient(e.name, clients)?.id, description: e.name, due: e.date, amount: e.amount, paidAt: e.date, paidAmount: e.amount, notes });
    } else {
      payables.push({ id: e.id, payee: whoOf(e.name), category: e.category, description: e.name, due: e.date, amount: e.amount, paidAt: e.date, paidAmount: e.amount, notes });
    }
  }
  return { receivables, payables };
}
