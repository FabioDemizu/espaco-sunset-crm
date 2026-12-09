export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n: number) => n.toLocaleString('pt-BR');
export const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
export const dateBR = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR') : '');
export const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const nowStamp = () =>
  new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
export const digits = (s: string) => s.replace(/\D/g, '');
export const initials = (name: string) =>
  name.replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Abre o WhatsApp com a mensagem pronta para o número informado. */
export function whatsappLink(phone: string, text: string) {
  let d = digits(phone);
  if (!d) return `https://wa.me/?text=${encodeURIComponent(text)}`; // sem número: o WhatsApp pede o contato
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

/** Data de hoje (AAAA-MM-DD) no horário local, não em UTC (depois das 21h em Brasília o UTC já é o dia seguinte). */
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Hoje + n dias (AAAA-MM-DD), no horário local. */
export const plusDaysISO = (n: number) => { const d = new Date(`${todayISO()}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
