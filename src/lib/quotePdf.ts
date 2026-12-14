import type { Company, Quote } from './types';
import { contractTotal } from './store';
import { brl, dateBR } from './format';
import { loadImage, type ContractFile } from './contractPdf';

const W = 210, H = 297, M = 18, CW = W - M * 2;
const GOLD: [number, number, number] = [176, 128, 46];
const DARK: [number, number, number] = [14, 12, 10];
const MUTED: [number, number, number] = [110, 104, 96];

const dateLong = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

export function quoteFileName(q: Quote) {
  const safe = (q.name || 'cliente').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
  return `Orcamento-${q.number}-${safe}.pdf`;
}

/** PDF da proposta de orçamento (cabeçalho com a marca, evento, serviços, valores, condições e validade). */
export async function buildQuotePdf(q: Quote, company: Company): Promise<ContractFile> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const logo = await loadImage('/brand/logo-pdf.jpg');
  let y = 0;

  const font = (size: number, bold = false, color: [number, number, number] = DARK) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...color); };
  const footer = () => {
    font(7.5, false, MUTED);
    const line = [company.legalName || company.name, company.cnpj && `CNPJ ${company.cnpj}`, company.phone, company.email].filter(Boolean).join('  ·  ');
    doc.setDrawColor(...GOLD); doc.setLineWidth(0.3); doc.line(M, H - 14, W - M, H - 14);
    doc.text(line, W / 2, H - 9.5, { align: 'center' });
  };
  const header = (first: boolean) => {
    if (first) {
      doc.setFillColor(...DARK); doc.rect(0, 0, W, 38, 'F');
      if (logo) doc.addImage(logo, 'JPEG', W / 2 - 26, 3.5, 52, 32);
      doc.setFillColor(...GOLD); doc.rect(0, 38, W, 0.9, 'F');
      y = 50;
    } else { doc.setFillColor(...GOLD); doc.rect(0, 0, W, 1.5, 'F'); y = 16; }
    footer();
  };
  const ensure = (h: number) => { if (y + h > H - 20) { doc.addPage(); header(false); } };
  const para = (t: string, size = 9.5, bold = false, color: [number, number, number] = DARK, indent = 0) => {
    font(size, bold, color);
    for (const l of doc.splitTextToSize(t, CW - indent) as string[]) { ensure(size * 0.5); doc.text(l, M + indent, y); y += size * 0.45; }
  };
  const section = (t: string) => {
    ensure(14); y += 3;
    font(9, true, GOLD); doc.text(t.toUpperCase(), M, y);
    doc.setDrawColor(...GOLD); doc.setLineWidth(0.3); doc.line(M, y + 1.6, W - M, y + 1.6);
    y += 7;
  };

  header(true);
  font(17, true); doc.text('PROPOSTA DE ORÇAMENTO', W / 2, y, { align: 'center' }); y += 6.5;
  font(9.5, false, MUTED); doc.text(`Nº ${q.number}  ·  ${dateBR(q.createdAt)}`, W / 2, y, { align: 'center' }); y += 9;

  section('Para');
  para(q.name, 11, true);
  para([q.phone, q.email].filter(Boolean).join('  ·  '), 9.5, false, MUTED);

  section('Evento');
  const dur = q.durationHours || 0;
  const rows: [string, string][] = [
    ['Tipo', q.eventType],
    ['Data', q.eventDate ? dateLong(q.eventDate) : 'a definir'],
    ...(q.startTime ? [['Horário', `a partir das ${q.startTime}${dur ? ` · ${dur} horas de evento` : ''}`] as [string, string]] : dur ? [['Duração', `${dur} horas`] as [string, string]] : []),
    ...(q.guests ? [['Convidados', `${q.guests} pessoas`] as [string, string]] : []),
    ['Local', [company.name, company.address, company.city].filter(Boolean).join(', ')],
  ];
  for (const [k, v] of rows) {
    ensure(6); font(9.5, true, MUTED); doc.text(k, M, y);
    font(9.5); const lines = doc.splitTextToSize(v, CW - 32) as string[]; doc.text(lines, M + 32, y); y += 4.6 * lines.length + 0.6;
  }

  section('Serviços');
  // Cabeçalho da tabela
  const cQ = M + CW - 62, cU = M + CW - 30, cT = M + CW;
  font(8, true, MUTED); doc.text('DESCRIÇÃO', M, y); doc.text('QTD', cQ, y, { align: 'right' }); doc.text('VALOR UNIT.', cU, y, { align: 'right' }); doc.text('TOTAL', cT, y, { align: 'right' }); y += 2;
  doc.setDrawColor(220, 214, 204); doc.setLineWidth(0.2); doc.line(M, y, W - M, y); y += 5;
  for (const it of q.items.filter((i) => i.description.trim() || i.price)) {
    font(10, true);
    const desc = doc.splitTextToSize(it.description || 'Serviço', CW - 72) as string[];
    font(8.5); const det = it.details?.trim() ? doc.splitTextToSize(it.details.trim(), CW - 72) as string[] : [];
    ensure(desc.length * 4.8 + det.length * 3.9 + 4);
    font(10, true); doc.text(desc, M, y);
    font(9.5); doc.text(String(it.qty).replace('.', ','), cQ, y, { align: 'right' }); doc.text(brl(it.price), cU, y, { align: 'right' });
    font(10, true); doc.text(brl(it.qty * it.price), cT, y, { align: 'right' });
    y += desc.length * 4.8;
    if (det.length) { font(8.5, false, MUTED); doc.text(det, M, y - 0.6); y += det.length * 3.9; }
    y += 1.2; doc.setDrawColor(235, 230, 222); doc.line(M, y, W - M, y); y += 5;
  }
  const subtotal = q.items.reduce((s, i) => s + i.qty * i.price, 0);
  const total = contractTotal(q);
  ensure(24);
  if (q.discount) {
    font(9.5, false, MUTED); doc.text('Subtotal', cU, y, { align: 'right' }); doc.text(brl(subtotal), cT, y, { align: 'right' }); y += 5;
    doc.text('Desconto', cU, y, { align: 'right' }); doc.text(`− ${brl(q.discount)}`, cT, y, { align: 'right' }); y += 6;
  }
  doc.setFillColor(...DARK); doc.roundedRect(W - M - 82, y - 5.5, 82, 11, 1.5, 1.5, 'F');
  font(9, true, [230, 205, 150]); doc.text('VALOR TOTAL', W - M - 78, y + 1.6);
  font(13, true, [255, 255, 255]); doc.text(brl(total), W - M - 4, y + 1.8, { align: 'right' });
  y += 12;

  if (q.terms.trim()) { section('Condições de pagamento'); for (const p of q.terms.trim().split(/\n+/)) { para(p); y += 1; } }
  if (company.paymentInfo?.trim()) { section('Dados para pagamento'); para(company.paymentInfo.trim(), 9, false, MUTED); }
  if (q.notes?.trim()) { section('Observações'); para(q.notes.trim()); }

  ensure(22); y += 4;
  doc.setFillColor(248, 243, 233); doc.roundedRect(M, y, CW, 15, 2, 2, 'F');
  font(9.5, true); doc.text(`Proposta válida até ${dateBR(q.validUntil)}.`, M + 5, y + 6);
  font(8.5, false, MUTED); doc.text('A data do evento só fica reservada após a assinatura do contrato e o pagamento do sinal.', M + 5, y + 11);
  y += 22;
  if (q.seller) { ensure(10); para(`Atendimento: ${q.seller}${company.phone ? `  ·  ${company.phone}` : ''}`, 9, false, MUTED); }

  return { blob: doc.output('blob'), name: quoteFileName(q) };
}
