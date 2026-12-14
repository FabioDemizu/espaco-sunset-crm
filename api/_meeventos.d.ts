// Tipos para usar no navegador (src/) as funções de api/_meeventos.js.
export interface Pay { id: string; date: string; amount: number; name: string }
export function matchPlanilha(paid: Pay[], receitas: Pay[]): Map<string, string[]>;
export function sameName(meName: string, text: string): boolean;
export function planServices<S extends { id: string; meId?: string }>(catalog: { id: string; name: string; price: number; details: string }[], services: S[], today: string): import('../src/lib/types').Service[];
