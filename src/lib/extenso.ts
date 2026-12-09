/** Números por extenso em português (para o contrato: "R$ 3.000,00 (três mil reais)"). */

const UNI = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez',
  'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

/** 0–999 */
function ate999(n: number): string {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(CEM[c]);
  if (r) parts.push(r < 20 ? UNI[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ` e ${UNI[r % 10]}` : ''));
  return parts.join(' e ');
}

/** Número inteiro por extenso: 58 → "cinquenta e oito"; 1500 → "mil e quinhentos". */
export function extenso(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n < 1000) return n === 0 ? 'zero' : ate999(n);
  const groups: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 1000)) groups.push(x % 1000);
  const names = [
    () => '',
    (g: number) => (g === 1 ? 'mil' : `${ate999(g)} mil`),
    (g: number) => (g === 1 ? 'um milhão' : `${ate999(g)} milhões`),
    (g: number) => (g === 1 ? 'um bilhão' : `${ate999(g)} bilhões`),
  ];
  const parts: { text: string; g: number }[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    parts.push({ text: i === 0 ? ate999(g) : names[i](g), g });
  }
  // "e" antes do último grupo quando ele é menor que 100 ou centena redonda (mil e quinhentos, mil e vinte).
  return parts.map((p, i) => {
    if (i === 0) return p.text;
    const last = i === parts.length - 1;
    return (last && (p.g < 100 || p.g % 100 === 0) ? ' e ' : ' ') + p.text;
  }).join('');
}

/** Valor em reais por extenso: 3000 → "três mil reais"; 1500.5 → "mil e quinhentos reais e cinquenta centavos". */
export function reaisExtenso(v: number): string {
  const cents = Math.round(Math.abs(v) * 100);
  const r = Math.floor(cents / 100), c = cents % 100;
  const out: string[] = [];
  if (r) {
    const t = extenso(r);
    const de = r >= 1_000_000 && r % 1_000_000 === 0 ? ' de' : '';
    out.push(`${t}${de} ${r === 1 ? 'real' : 'reais'}`);
  }
  if (c) out.push(`${extenso(c)} ${c === 1 ? 'centavo' : 'centavos'}`);
  return out.length ? out.join(' e ') : 'zero reais';
}

/** "6 (seis)" / "07 (sete)" */
export const numExtenso = (n: number, pad = 0) => `${String(Math.round(n)).padStart(pad, '0')} (${extenso(n)})`;
