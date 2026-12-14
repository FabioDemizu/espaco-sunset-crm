import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import { dataBackend } from './data';
import { DEFAULT_COMPANY } from './seed';
import { todayISO } from './format';
import type { Client, Company, Contract, Data, DueStatus, Role, Supplier, Table } from './types';

const EMPTY: Data = { clients: [], suppliers: [], contracts: [], receivables: [], payables: [], appointments: [], leads: [], stock: [], checklists: [], quotes: [], services: [], company: DEFAULT_COMPANY };

type Row<T extends Table> = Data[T][number];

interface Store extends Data {
  ready: boolean;
  loadError: string;
  syncError: string;
  dismissSyncError: () => void;
  reload: () => void;
  role: Role;
  canFinance: boolean;
  save: <T extends Table>(table: T, row: Row<T>) => void;
  /** Grava muitas linhas de uma vez (importação); devolve quando terminou. */
  saveMany: <T extends Table>(table: T, rows: Row<T>[]) => Promise<void>;
  remove: (table: Table, id: string) => void;
  saveCompany: (c: Company) => Promise<void>;
  clientById: (id?: string) => Client | undefined;
  supplierById: (id?: string) => Supplier | undefined;
  contractById: (id?: string) => Contract | undefined;
  nextContractNumber: () => number;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [syncError, setSyncError] = useState('');
  const saving = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const reload = useCallback(async () => {
    try {
      if (saving.current) { timer.current = setTimeout(reload, 600); return; }
      setData(await dataBackend.load());
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    reload();
    const stop = dataBackend.subscribe(() => { clearTimeout(timer.current); timer.current = setTimeout(reload, 400); });
    return () => { stop(); clearTimeout(timer.current); };
  }, [user, reload]);

  const run = useCallback((p: Promise<void>) => {
    saving.current++;
    p.catch((e) => { setSyncError((e as Error).message); }).finally(() => { saving.current--; if (!saving.current) reload(); });
  }, [reload]);

  const store = useMemo<Store>(() => {
    const role: Role = user?.role ?? 'Comercial';
    return {
      ...data,
      ready, loadError, syncError, dismissSyncError: () => setSyncError(''), reload,
      role,
      canFinance: role === 'Financeiro' || role === 'Diretoria',
      save: (table, row) => {
        setData((d) => {
          const list = d[table] as { id: string }[];
          const i = list.findIndex((x) => x.id === row.id);
          const next = i >= 0 ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row];
          return { ...d, [table]: next };
        });
        run(dataBackend.save(table, row));
      },
      saveMany: async (table, rows) => {
        setData((d) => {
          const byId = new Map(rows.map((r) => [r.id, r]));
          const list = (d[table] as { id: string }[]).map((x) => byId.get(x.id) ?? x);
          const have = new Set(list.map((x) => x.id));
          return { ...d, [table]: [...list, ...rows.filter((r) => !have.has(r.id))] };
        });
        saving.current++;
        try { await dataBackend.saveMany(table, rows); }
        finally { saving.current--; if (!saving.current) reload(); }
      },
      remove: (table, id) => {
        setData((d) => ({ ...d, [table]: (d[table] as { id: string }[]).filter((x) => x.id !== id) }));
        run(dataBackend.remove(table, id));
      },
      saveCompany: async (c) => { setData((d) => ({ ...d, company: c })); await dataBackend.saveCompany(c); },
      clientById: (id) => data.clients.find((c) => c.id === id),
      supplierById: (id) => data.suppliers.find((s) => s.id === id),
      contractById: (id) => data.contracts.find((c) => c.id === id),
      nextContractNumber: () => data.contracts.reduce((m, c) => Math.max(m, c.number || 0), 0) + 1,
    };
  }, [data, ready, loadError, syncError, reload, run, user]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore fora do StoreProvider');
  return c;
}

export const newId = () => crypto.randomUUID();

/** Situação de uma conta pelo vencimento e pagamento. */
export function dueStatus(x: { due: string; paidAt?: string }): DueStatus {
  if (x.paidAt) return 'Pago';
  const t = todayISO();
  if (x.due < t) return 'Vencido';
  if (x.due === t) return 'Vence hoje';
  return 'A vencer';
}

export function contractTotal(c: Pick<Contract, 'items' | 'discount'>) {
  return Math.max(0, c.items.reduce((s, i) => s + i.qty * i.price, 0) - (c.discount || 0));
}
