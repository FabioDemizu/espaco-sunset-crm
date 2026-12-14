import type { jsPDF as JsPDF } from 'jspdf';
import type { Client, Company, Contract } from './types';
import { contractTotal } from './store';
import { brl, dateBR, whatsappLink } from './format';
import { contractFields, fillTemplate, isTemplate } from './contractTemplate';
import { extenso } from './extenso';

export async function loadImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => ok(null); r.readAsDataURL(blob); });
  } catch { return null; }
}

const fileName = (k: Contract, client?: Client) => {
  const safe = (client?.name ?? 'cliente').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
  return `Contrato-${k.number}-${safe}.pdf`;
};

export interface ContractFile { blob: Blob; name: string }

/** Monta o PDF do contrato. Usa o modelo com campos; contratos antigos (só cláusulas) usam o layout antigo. */
export async function buildContractPdf(k: Contract, client: Client | undefined, company: Company): Promise<ContractFile> {
  const { jsPDF } = await import('jspdf');
  const name = fileName(k, client);
  const text = isTemplate(k.clauses) ? k.clauses : company.contractTemplate;
  if (!isTemplate(text)) return { blob: (await legacyPdf(jsPDF, k, client, company)).output('blob'), name };
  const mark = await loadImage('/brand/logo-dourado.png');
  // O nº de páginas aparece no próprio texto: monta, conta e remonta até bater.
  let pages = 0;
  let doc = renderTemplate(jsPDF, text, k, client, company, mark, pages);
  for (let i = 0; i < 3 && doc.getNumberOfPages() !== pages; i++) {
    pages = doc.getNumberOfPages();
    doc = renderTemplate(jsPDF, text, k, client, company, mark, pages);
  }
  return { blob: doc.output('blob'), name };
}

/** Baixa o arquivo no computador/celular. */
export function downloadFile({ blob, name }: ContractFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Gera e baixa o PDF do contrato. */
export async function contractPdf(k: Contract, client: Client | undefined, company: Company) {
  downloadFile(await buildContractPdf(k, client, company));
}

/** O aparelho consegue mandar o PDF anexado direto para o WhatsApp (menu Compartilhar)? */
export function canShareFile(f: ContractFile) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  try { return !!(touch && typeof nav.share === "function" && nav.canShare?.({ files: [new File([f.blob], f.name, { type: 'application/pdf' })] })); }
  catch { return false; }
}

/**
 * Envia o contrato pelo WhatsApp (chamar direto no clique: o iPhone exige).
 * Celular: abre o "Compartilhar" com o PDF anexado; é só escolher o WhatsApp e o contato.
 * Computador: baixa o PDF e abre a conversa do cliente com a mensagem pronta; aí é só arrastar o arquivo para a conversa.
 */
export async function sendContractWhatsapp(f: ContractFile, message: string, phone: string): Promise<'shared' | 'cancelled' | 'fallback'> {
  if (canShareFile(f)) {
    try { await navigator.share({ files: [new File([f.blob], f.name, { type: 'application/pdf' })], text: message }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  downloadFile(f);
  window.open(whatsappLink(phone, message), '_blank', 'noopener');
  return 'fallback';
}

// ---------------------------------------------------------------- modelo com campos

type Seg = { t: string; b: boolean };
type Word = Seg[];

const A4W = 210, A4H = 297;
const ML = 20, MR = 20, MT = 18, MB = 18;
const CW = A4W - ML - MR;
const FS = 10; // tamanho do texto
const LH = 4.7; // altura da linha (mm)
const PARA = 3.2; // espaço entre parágrafos

/** "a **b** c" → segmentos com negrito. */
function parseInline(s: string): Seg[] {
  return s.split('**').map((t, i) => ({ t, b: i % 2 === 1 })).filter((x) => x.t);
}

/** Segmentos → palavras (uma palavra pode misturar negrito e normal, ex.: "**Teofa**,"). */
function toWords(segs: Seg[]): Word[] {
  const words: Word[] = [];
  let cur: Word = [];
  for (const seg of segs) {
    const parts = seg.t.split(/(\s+)/);
    for (const p of parts) {
      if (!p) continue;
      if (/^\s+$/.test(p)) { if (cur.length) { words.push(cur); cur = []; } }
      else cur.push({ t: p, b: seg.b });
    }
  }
  if (cur.length) words.push(cur);
  return words;
}

function renderTemplate(
  jsPDF: typeof JsPDF, template: string, k: Contract, client: Client | undefined, company: Company, mark: string | null, pages: number,
) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const total = contractTotal(k);
  const fields = contractFields(k, client, company, total, pages);
  const body = fillTemplate(template.replace(/\r\n/g, '\n'), fields);
  let y = MT;

  const font = (b: boolean, size = FS) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(size); };
  /** Largura sem kerning: o jsPDF mede com kerning, mas escreve sem (as palavras grudavam em "LOCATÁRIO"). */
  const tw = (t: string) => (doc.getStringUnitWidth(t, { doKerning: false } as never) * doc.getFontSize()) / doc.internal.scaleFactor;
  const ww = (w: Word, size = FS) => w.reduce((s, g) => { font(g.b, size); return s + tw(g.t); }, 0);

  const watermark = () => {
    if (!mark) return;
    const w = 150, h = w * (494 / 800);
    const G = (doc as unknown as { GState: new (o: object) => unknown }).GState;
    const setG = (o: number) => (doc as unknown as { setGState: (g: unknown) => void }).setGState(new G({ opacity: o }));
    setG(0.13);
    doc.addImage(mark, 'PNG', (A4W - w) / 2, (A4H - h) / 2, w, h, 'marca', 'FAST');
    setG(1);
  };
  const newPage = () => { doc.addPage(); watermark(); y = MT; };
  const ensure = (h: number) => { if (y + h > A4H - MB) newPage(); };

  /** Escreve uma linha de palavras a partir de x; justify = espalha até a largura. */
  const drawLine = (line: Word[], x: number, width: number, justify: boolean, size = FS) => {
    font(false, size);
    const space = tw(' ');
    const widths = line.map((w) => ww(w, size));
    const used = widths.reduce((a, b) => a + b, 0);
    const gap = justify && line.length > 1 ? (width - used) / (line.length - 1) : space;
    let cx = x;
    line.forEach((w, i) => {
      for (const g of w) { font(g.b, size); doc.text(g.t, cx, y); cx += tw(g.t); }
      if (i < line.length - 1) cx += gap;
    });
  };

  /** Parágrafo justificado; quebras de linha simples dentro dele são respeitadas. */
  const paragraph = (src: string, opts: { indent?: number; bullet?: string; center?: boolean; size?: number; justify?: boolean } = {}) => {
    const size = opts.size ?? FS;
    const lh = LH * (size / FS);
    const x = ML + (opts.indent ?? 0);
    const width = CW - (opts.indent ?? 0);
    const hardLines = src.split('\n');
    let firstLine = true;
    for (const hard of hardLines) {
      const words = toWords(parseInline(hard));
      font(false, size);
      const space = tw(' ');
      let line: Word[] = [];
      let lw = 0;
      const flush = (last: boolean) => {
        if (!line.length) return;
        ensure(lh);
        if (opts.bullet && firstLine) { font(false, size); doc.text(opts.bullet, x - 4, y); }
        if (opts.center) {
          const used = line.reduce((s, w) => s + ww(w, size), 0) + space * (line.length - 1);
          drawLine(line, ML + (CW - used) / 2, used, false, size);
        } else drawLine(line, x, width, !last && opts.justify !== false, size);
        y += lh; line = []; lw = 0; firstLine = false;
      };
      for (const w of words) {
        const wWidth = ww(w, size);
        const next = line.length ? lw + space + wWidth : wWidth;
        if (line.length && next > width) flush(false);
        line.push(w); lw = line.length === 1 ? wWidth : lw + space + wWidth;
      }
      flush(true);
      if (!words.length) y += lh;
    }
    y += PARA;
  };

  const parcelas = () => {
    const cols = [34, 42, 40, 54]; // Em N parcelas | Vencimento | Valor | Forma
    const xs = [ML, ML + 34, ML + 76, ML + 116];
    const rh = 4.6;
    const rows = k.installments;
    const tableH = rh * (rows.length + 2);
    ensure(tableH + 2);
    doc.setDrawColor(40, 40, 40); doc.setLineWidth(0.2);
    font(false, 8.5);
    const cell = (i: number, t: string, ty: number) => doc.text(t, xs[i] + cols[i] / 2, ty, { align: 'center' });
    const top = y;
    // cabeçalho
    for (let i = 1; i < 4; i++) { doc.rect(xs[i], top, cols[i], rh); cell(i, ['', 'Vencimento', 'Valor', 'Forma de Pagamento'][i], top + rh - 1.3); }
    rows.forEach((p, r) => {
      const ry = top + rh * (r + 1);
      for (let i = 1; i < 4; i++) doc.rect(xs[i], ry, cols[i], rh);
      cell(1, dateBR(p.due), ry + rh - 1.3); cell(2, brl(p.amount), ry + rh - 1.3); cell(3, p.method || 'PIX', ry + rh - 1.3);
    });
    // coluna "Em N parcelas" ocupa as linhas das parcelas
    const n = rows.length;
    doc.rect(xs[0], top + rh, cols[0], rh * Math.max(1, n));
    cell(0, n ? (n === 1 ? 'À vista' : `Em ${n} parcelas`) : '', top + rh + (rh * Math.max(1, n)) / 2 + 1.2);
    const ty = top + rh * (Math.max(1, n) + 1);
    doc.rect(xs[3], ty, cols[3], rh); cell(3, `Valor Total ${brl(total)}`, ty + rh - 1.3);
    y = ty + rh + 5;
  };

  const assinaturas = () => {
    const sig = (label: string, name: string) => {
      ensure(30);
      y += 14;
      doc.setDrawColor(30, 30, 30); doc.setLineWidth(0.25); doc.line(ML, y, ML + 70, y);
      y += 4.5; font(false); doc.text(label, ML, y);
      y += 4.5; font(true); doc.text(name, ML, y);
      y += 4;
    };
    sig('LOCADORA', fields['empresa.razao']);
    sig('LOCATÁRIO', fields['locatario.assinante'] || '________________');
    y += PARA;
  };

  const testemunhas = () => {
    ensure(36);
    y += 6; font(false); doc.text('Testemunhas:', ML, y); y += 9;
    const col2 = ML + CW / 2 + 5;
    doc.setLineWidth(0.25);
    for (const label of ['Nome:', 'Documento:']) {
      doc.text(label, ML, y); doc.text(label, col2, y);
      y += 6; doc.line(ML, y, ML + 72, y); doc.line(col2, y, col2 + 72, y);
      y += 8;
    }
    y += PARA;
  };

  watermark();
  for (const raw of body.split(/\n\s*\n/)) {
    const block = raw.replace(/^\n+|\s+$/g, '');
    if (!block.trim()) continue;
    const tag = block.trim().toLowerCase();
    if (tag === '[[parcelas]]') { parcelas(); continue; }
    if (tag === '[[assinaturas]]') { assinaturas(); continue; }
    if (tag === '[[testemunhas]]') { testemunhas(); continue; }
    if (tag === '[[nova pagina]]' || tag === '[[nova página]]' || tag === '[[quebra]]') { newPage(); continue; }
    if (block.startsWith('# ')) { y += 2; paragraph(`**${block.slice(2).trim()}**`, { center: true, size: 10.5 }); y += 4; continue; }
    if (block.startsWith('## ')) { y += 4; paragraph(`**${block.slice(3).trim()}**`, { center: true }); continue; }
    if (block.startsWith('### ')) { paragraph(`**${block.slice(4).trim()}**`, { justify: false }); continue; }
    if (block.startsWith('- ')) { paragraph(block.slice(2).trim(), { indent: 6, bullet: '•' }); continue; }
    paragraph(block);
  }
  return doc;
}

// ---------------------------------------------------------------- layout antigo (contratos sem modelo)

async function legacyPdf(jsPDF: typeof JsPDF, k: Contract, client: Client | undefined, company: Company): Promise<JsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 18, CWl = W - M * 2;
  let y = 0;
  const logo = await loadImage('/brand/logo-pdf.jpg');
  const header = (first = false) => {
    if (first) {
      doc.setFillColor(14, 12, 10); doc.rect(0, 0, W, 34, 'F');
      if (logo) doc.addImage(logo, 'JPEG', W / 2 - 24, 3, 48, 29.6);
      doc.setFillColor(214, 160, 66); doc.rect(0, 34, W, 0.8, 'F');
      y = 46;
    } else { doc.setFillColor(214, 160, 66); doc.rect(0, 0, W, 1.5, 'F'); y = 16; }
  };
  const ensure = (h: number) => { if (y + h > 280) { doc.addPage(); header(); } };
  const text = (t: string, size = 10, style: 'normal' | 'bold' = 'normal', gap = 1.5) => {
    doc.setFont('helvetica', style); doc.setFontSize(size);
    for (const l of doc.splitTextToSize(t, CWl) as string[]) { ensure(size * 0.45); doc.text(l, M, y); y += size * 0.42 + gap; }
  };
  header(true);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('CONTRATO DE PRESTAÇÃO DE SERVIÇOS PARA EVENTO', W / 2, y, { align: 'center' }); y += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`Contrato nº ${k.number}`, W / 2, y, { align: 'center' }); y += 10;
  text('CONTRATADA', 10, 'bold');
  text([company.legalName || company.name, company.cnpj && `CNPJ ${company.cnpj}`, [company.address, company.city].filter(Boolean).join(' · ')].filter(Boolean).join('\n'));
  y += 3; text('CONTRATANTE', 10, 'bold');
  text([client?.name ?? '', client?.doc && `${client.kind === 'PJ' ? 'CNPJ' : 'CPF'} ${client.doc}`, [client?.address, client?.city].filter(Boolean).join(' · ')].filter(Boolean).join('\n'));
  y += 3; text('DO EVENTO', 10, 'bold');
  text([`Evento: ${k.title || k.eventType} (${k.eventType})`, `Data: ${dateBR(k.eventDate)}${k.startTime ? `, das ${k.startTime}` : ''}${k.endTime ? ` às ${k.endTime}` : ''}`, k.guests ? `Convidados: ${k.guests}` : ''].filter(Boolean).join('\n'));
  y += 3; text('DOS SERVIÇOS', 10, 'bold');
  text(k.items.map((i) => `${i.qty} × ${i.description}: ${brl(i.qty * i.price)}`).join('\n'));
  if (k.discount) text(`Desconto: - ${brl(k.discount)}`);
  text(`VALOR TOTAL: ${brl(contractTotal(k))}`, 11, 'bold');
  if (k.installments.length) {
    y += 3; text(`FORMA DE PAGAMENTO (${extenso(k.installments.length)} parcela${k.installments.length > 1 ? 's' : ''})`, 10, 'bold');
    text(k.installments.map((p, n) => `${n + 1}. ${p.description || `Parcela ${n + 1}`}: ${brl(p.amount)}, vencimento ${dateBR(p.due)}`).join('\n'));
  }
  if (k.clauses.trim()) {
    y += 3; text('CLÁUSULAS', 10, 'bold');
    for (const para of k.clauses.trim().split(/\n\s*\n/)) { text(para.replace(/\n/g, ' ').trim(), 9.5); y += 2; }
  }
  ensure(40); y += 20;
  const sig = (label: string, name: string, x: number) => {
    doc.setDrawColor(30, 24, 28); doc.line(x, y, x + 70, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(name, x + 35, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.text(label, x + 35, y + 9.5, { align: 'center' });
  };
  sig('CONTRATADA', company.legalName || company.name, M);
  sig('CONTRATANTE', client?.name ?? '', W - M - 70);
  return doc;
}
