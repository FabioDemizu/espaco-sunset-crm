import type { Client, Company, Contract } from './types';
import { contractTotal } from './store';
import { brl, dateBR } from './format';

/** Valor por extenso não é necessário: o contrato mostra os números e as parcelas. */
export async function contractPdf(k: Contract, client: Client | undefined, company: Company) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 18, CW = W - M * 2;
  let y = 0;

  const header = () => {
    doc.setFillColor(234, 88, 48); doc.rect(0, 0, W, 4, 'F');
    doc.setFillColor(190, 50, 110); doc.rect(W * 0.66, 0, W * 0.34, 4, 'F');
    y = 16;
  };
  const ensure = (h: number) => { if (y + h > 280) { doc.addPage(); header(); } };
  const text = (t: string, size = 10, style: 'normal' | 'bold' = 'normal', gap = 1.5) => {
    doc.setFont('helvetica', style); doc.setFontSize(size);
    const lines = doc.splitTextToSize(t, CW) as string[];
    for (const l of lines) { ensure(size * 0.45); doc.text(l, M, y); y += size * 0.42 + gap; }
  };
  const space = (h = 3) => { y += h; };

  header();
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text('CONTRATO DE PRESTAÇÃO DE SERVIÇOS PARA EVENTO', W / 2, y, { align: 'center' }); y += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(`Contrato nº ${k.number}`, W / 2, y, { align: 'center' }); y += 10;

  text('CONTRATADA', 10, 'bold');
  text([
    company.legalName || company.name,
    company.cnpj && `CNPJ ${company.cnpj}`,
    [company.address, company.city].filter(Boolean).join(' · '),
    [company.phone, company.email].filter(Boolean).join(' · '),
  ].filter(Boolean).join('\n'));
  space();
  text('CONTRATANTE', 10, 'bold');
  text([
    client?.name ?? '',
    client?.doc && `${client.kind === 'PJ' ? 'CNPJ' : 'CPF'} ${client.doc}`,
    client?.rg && `${client.kind === 'PJ' ? 'IE' : 'RG'} ${client.rg}`,
    [client?.address, client?.city].filter(Boolean).join(' · '),
    [client?.phone, client?.email].filter(Boolean).join(' · '),
  ].filter(Boolean).join('\n'));
  space();

  text('DO EVENTO', 10, 'bold');
  text([
    `Evento: ${k.title || k.eventType} (${k.eventType})`,
    `Data: ${dateBR(k.eventDate)}${k.startTime ? `, das ${k.startTime}` : ''}${k.endTime ? ` às ${k.endTime}` : ''}`,
    k.guests ? `Número de convidados: ${k.guests}` : '',
  ].filter(Boolean).join('\n'));
  space();

  text('DOS SERVIÇOS CONTRATADOS', 10, 'bold');
  space(1);
  doc.setFontSize(9); doc.setFont('helvetica', 'bold');
  ensure(8);
  doc.setFillColor(246, 240, 236); doc.rect(M, y - 4, CW, 6, 'F');
  doc.text('Descrição', M + 2, y); doc.text('Qtd', M + CW - 62, y, { align: 'right' });
  doc.text('Valor unit.', M + CW - 32, y, { align: 'right' }); doc.text('Total', M + CW - 2, y, { align: 'right' });
  y += 6; doc.setFont('helvetica', 'normal');
  for (const i of k.items) {
    const lines = doc.splitTextToSize(i.description, CW - 75) as string[];
    ensure(lines.length * 4.5 + 2);
    doc.text(lines, M + 2, y);
    doc.text(String(i.qty), M + CW - 62, y, { align: 'right' });
    doc.text(brl(i.price), M + CW - 32, y, { align: 'right' });
    doc.text(brl(i.qty * i.price), M + CW - 2, y, { align: 'right' });
    y += lines.length * 4.5 + 1.5;
  }
  doc.setDrawColor(234, 226, 222); doc.line(M, y - 2, M + CW, y - 2); y += 2;
  if (k.discount) { doc.text(`Desconto: - ${brl(k.discount)}`, M + CW - 2, y, { align: 'right' }); y += 5; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
  doc.text(`VALOR TOTAL: ${brl(contractTotal(k))}`, M + CW - 2, y, { align: 'right' }); y += 8;

  if (k.installments.length) {
    text('FORMA DE PAGAMENTO', 10, 'bold');
    text(k.installments.map((p, n) => `${n + 1}. ${p.description || `Parcela ${n + 1}`}: ${brl(p.amount)}, vencimento ${dateBR(p.due)}`).join('\n'), 10);
    if (company.pix) text(`Pagamentos via PIX: ${company.pix}`, 9);
    space();
  }

  if (k.clauses.trim()) {
    text('CLÁUSULAS', 10, 'bold');
    for (const para of k.clauses.trim().split(/\n\s*\n/)) {
      const [first, ...rest] = para.split('\n');
      if (rest.length && /^\d+[.)]/.test(first.trim())) { text(first.trim(), 9.5, 'bold', 1); text(rest.join(' ').trim(), 9.5); }
      else text(para.replace(/\n/g, ' ').trim(), 9.5);
      space(2);
    }
  }
  if (k.notes?.trim()) { text('OBSERVAÇÕES', 10, 'bold'); text(k.notes.trim(), 9.5); space(); }

  ensure(50);
  space(6);
  text(`${company.city || '________________'}, ${dateBR(new Date().toISOString().slice(0, 10))}.`, 10);
  space(18);
  const sig = (label: string, name: string, x: number) => {
    doc.setDrawColor(30, 24, 28); doc.line(x, y, x + 70, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text(name, x + 35, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.text(label, x + 35, y + 9.5, { align: 'center' });
  };
  sig('CONTRATADA', company.legalName || company.name, M);
  sig('CONTRATANTE', client?.name ?? '', W - M - 70);

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p); doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(115, 106, 112);
    doc.text(`${company.name} · Contrato nº ${k.number} · página ${p} de ${pages}`, W / 2, 290, { align: 'center' });
    doc.setTextColor(0, 0, 0);
  }
  const safe = (client?.name ?? 'cliente').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
  doc.save(`Contrato-${k.number}-${safe}.pdf`);
}
