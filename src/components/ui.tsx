import clsx from 'clsx';
import type { ReactNode, SelectHTMLAttributes, InputHTMLAttributes } from 'react';
import { useEffect, useState } from 'react';

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ title, icon, action, className, children, bodyClass }: {
  title?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string; children: ReactNode; bodyClass?: string;
}) {
  return (
    <section className={clsx('card', className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="card-title flex items-center gap-2">{icon}{title}</h2>
          {action}
        </header>
      )}
      <div className={clsx('p-5', bodyClass)}>{children}</div>
    </section>
  );
}

const TONES: Record<string, string> = {
  // contrato
  'Orçamento': 'bg-soft text-muted', Enviado: 'bg-info/10 text-info', Assinado: 'bg-ok/10 text-ok', Realizado: 'bg-accent/10 text-accent', Cancelado: 'bg-danger/10 text-danger',
  // contas
  Pago: 'bg-ok/10 text-ok', Recebido: 'bg-ok/10 text-ok', Vencido: 'bg-danger/10 text-danger', 'Vence hoje': 'bg-warn/15 text-warn', 'A vencer': 'bg-info/10 text-info',
  // usuários
  Ativo: 'bg-ok/10 text-ok', Inativo: 'bg-soft text-muted',
};

export function Badge({ status, className }: { status: string; className?: string }) {
  return (
    <span className={clsx('inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', TONES[status] ?? 'bg-soft text-muted', className)}>
      {status}
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="label flex items-center justify-between gap-2">{label}{hint}</span>
      {children}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={clsx('input', props.className)} />;
}

/** "12.345,67", "12345,67", "12345.67" ou "1.500" → número. Vazio → 0. */
export function parseDecimal(t: string): number | undefined {
  let s = t.replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}
const fmtDecimal = (n: number, decimals: number, money?: boolean) => n.toLocaleString('pt-BR', { minimumFractionDigits: money ? 2 : 0, maximumFractionDigits: decimals });

/**
 * Campo de número no jeito brasileiro: aceita centavos com vírgula (12.345,67) ou ponto, e milhar com ponto.
 * (O campo "number" do navegador recusa decimais e vírgula.)
 */
export function NumberInput({ value, onValue, decimals = 2, money, showZero, className, onBlur, onFocus, ...props }:
  Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'defaultValue'> & { value: number | undefined; onValue: (n: number) => void; decimals?: number; showZero?: boolean; /** Reais: mostra sempre 2 casas (1.500,50). */ money?: boolean }) {
  const shown = (n: number | undefined) => (n || (showZero && n === 0) ? fmtDecimal(n ?? 0, decimals, money) : '');
  const [text, setText] = useState(() => shown(value));
  const [editing, setEditing] = useState(false);
  // Valor mudou por fora (outro campo, recarregar): mostra o novo, a não ser enquanto a pessoa digita.
  useEffect(() => { if (!editing) setText(shown(value)); }, [value, editing]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input {...props} type="text" inputMode="decimal" autoComplete="off" value={text} className={clsx('input', className)}
      onFocus={(e) => { setEditing(true); onFocus?.(e); }}
      onChange={(e) => { setText(e.target.value); const n = parseDecimal(e.target.value); if (n !== undefined && n >= 0) onValue(n); }}
      onBlur={(e) => { setEditing(false); setText(shown(parseDecimal(e.target.value) ?? value)); onBlur?.(e); }} />
  );
}

export function Select({ options, className, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { options: readonly (string | { value: string; label: string })[] }) {
  return (
    <select {...props} className={clsx('input pr-8', className)}>
      {options.map((o) => typeof o === 'string'
        ? <option key={o} value={o}>{o}</option>
        : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Stat({ label, value, icon, tone, hint }: { label: string; value: ReactNode; icon?: ReactNode; tone?: 'primary' | 'ok' | 'danger'; hint?: ReactNode }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      {icon && <div className={clsx('shrink-0', tone === 'primary' ? 'text-primary' : tone === 'danger' ? 'text-danger' : tone === 'ok' ? 'text-ok' : 'text-muted')}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
        <div className={clsx('tabular font-display text-xl font-bold leading-tight', tone === 'ok' && 'text-ok', tone === 'primary' && 'text-primary', tone === 'danger' && 'text-danger')}>{value}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center gap-3 text-sm font-medium">
      <span className={clsx('relative h-5 w-9 rounded-full transition', checked ? 'bg-primary' : 'bg-line')}>
        <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

/**
 * Janela sobre a tela. Nunca passa da altura da tela: o título fica fixo e o conteúdo rola por dentro.
 * size "wide" para formulários grandes (ex.: cadastro de cliente).
 */
export function Modal({ open, title, onClose, children, size = 'normal' }: { open: boolean; title: string; onClose: () => void; children: ReactNode; size?: 'normal' | 'wide' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6" onClick={onClose}>
      <div className={clsx('card flex max-h-full w-full flex-col overflow-hidden', size === 'wide' ? 'max-w-5xl' : 'max-w-2xl')}
        onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <header className="flex shrink-0 items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="card-title">{title}</h2>
          <button className="btn-ghost h-8 px-2" onClick={onClose} aria-label="Fechar">✕</button>
        </header>
        <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">{children}</div>;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={clsx('input', props.className)} />;
}

/** Pergunta "tem certeza?" antes de apagar. */
export function Confirm({ open, title, message, onCancel, onConfirm, confirmLabel = 'Apagar' }: {
  open: boolean; title: string; message: ReactNode; onCancel: () => void; onConfirm: () => void; confirmLabel?: string;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <div className="text-sm">{message}</div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-outline" onClick={onCancel}>Cancelar</button>
        <button className="btn bg-danger text-white hover:brightness-110" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}

/** Campo de busca padrão das listas. */
export function Search({ value, onChange, placeholder = 'Buscar…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input className="input max-w-xs" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />;
}
