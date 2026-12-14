import type { Service } from './types';
import type { MeTemplate } from './meeventos';
import { planServices } from '../../api/_meeventos.js';

/** Modelos do Me Eventos que ainda não estão nos serviços do CRM (os excluídos aqui não voltam). */
export const servicesFromMe = (catalog: MeTemplate[], services: Service[], today: string): Service[] => planServices(catalog, services, today);

/** Ano que aparece no nome ("2027 LOCAÇÃO…" → 2027). */
export const nameYear = (name: string) => Number(name.match(/\b(20\d\d)\b/)?.[1]) || undefined;

/** Nome para outro ano: troca o ano do nome, ou põe o ano na frente se não tem. */
export function nameForYear(name: string, year: number) {
  return nameYear(name) ? name.replace(/\b20\d\d\b/, String(year)) : `${year} ${name}`;
}

/** Aplica o reajuste (%) e arredonda (0 = centavos; 10, 50, 100 = para cima, na dezena/centena). */
export function adjust(price: number, pct: number, roundTo: number) {
  const v = price * (1 + pct / 100);
  return roundTo ? Math.ceil(Math.round(v * 100) / 100 / roundTo) * roundTo : Math.round(v * 100) / 100;
}
