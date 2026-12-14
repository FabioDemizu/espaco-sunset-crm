import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  Calculator, CalendarDays, CalendarCheck, ListChecks, CalendarClock, FileSignature, KeyRound, LayoutDashboard, LogOut, Menu, Package, Settings, SquareKanban, Tags, Store, Truck, UserCog, Users, Wallet, X,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { useAuth } from '../lib/auth';
import { initials } from '../lib/format';
import type { Role } from '../lib/types';
import ChangePassword from './ChangePassword';
import { Modal } from './ui';

type NavItem = { to: string; label: string; icon: typeof Truck; roles?: Role[]; title: string; section?: string };
const FINANCE: Role[] = ['Financeiro', 'Diretoria'];

export const NAV: NavItem[] = [
  { to: '/', label: 'Painel', icon: LayoutDashboard, title: 'Painel' },
  { to: '/funil', label: 'Funil de vendas', icon: SquareKanban, title: 'Funil de vendas', section: 'Comercial' },
  { to: '/orcamentos', label: 'Orçamentos', icon: Calculator, title: 'Orçamentos', section: 'Comercial' },
  { to: '/servicos', label: 'Serviços', icon: Tags, title: 'Serviços', section: 'Comercial' },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, title: 'Agenda', section: 'Comercial' },
  { to: '/contratos', label: 'Contratos', icon: FileSignature, title: 'Contratos', section: 'Comercial' },
  { to: '/clientes', label: 'Clientes', icon: Users, title: 'Clientes', section: 'Comercial' },
  { to: '/contas-receber', label: 'Contas a Receber', icon: CalendarCheck, roles: FINANCE, title: 'Contas a Receber', section: 'Financeiro' },
  { to: '/contas-pagar', label: 'Contas a Pagar', icon: CalendarClock, roles: FINANCE, title: 'Contas a Pagar', section: 'Financeiro' },
  { to: '/fluxo-caixa', label: 'Fluxo de Caixa', icon: Wallet, roles: FINANCE, title: 'Fluxo de Caixa', section: 'Financeiro' },
  { to: '/fornecedores', label: 'Fornecedores', icon: Store, title: 'Fornecedores', section: 'Financeiro' },
  { to: '/checklist', label: 'Checklist de evento', icon: ListChecks, title: 'Checklist de evento', section: 'Operação' },
  { to: '/estoque', label: 'Estoque', icon: Package, title: 'Estoque', section: 'Operação' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, roles: ['Diretoria'], title: 'Configurações', section: 'Sistema' },
  { to: '/usuarios', label: 'Usuários', icon: UserCog, roles: ['Diretoria'], title: 'Usuários', section: 'Sistema' },
];

/** Telas que nunca podem ser escondidas (Usuários para a Diretoria não se trancar fora). */
export const ALWAYS = ['/usuarios'];
export function screensForRole(role: Role) {
  return NAV.filter((n) => (!n.roles || n.roles.includes(role)) && !ALWAYS.includes(n.to));
}
export function canSee(role: Role, hidden: string[] | undefined, to: string) {
  const n = NAV.find((x) => x.to === to);
  if (n?.roles && !n.roles.includes(role)) return false;
  return ALWAYS.includes(to) || !(hidden ?? []).includes(to);
}
const matches = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));

export function Logo({ className }: { className?: string }) {
  return <img src="/brand/logo-dourado.png" alt="Espaço Sunset · Festas e Eventos" className={className} />;
}

function ScreenLock({ children }: { children: React.ReactNode }) {
  const { role } = useStore();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const screen = [...NAV].sort((a, b) => b.to.length - a.to.length).find((n) => matches(n.to, pathname));
  if (!screen || canSee(role, user?.hidden, screen.to)) return <>{children}</>;
  if (screen.to === '/') {
    const first = NAV.find((n) => n.to !== '/' && canSee(role, user?.hidden, n.to));
    if (first) return <Navigate to={first.to} replace />;
  }
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center text-sm">
      <p className="font-semibold">Esta tela não está liberada para você.</p>
      <p className="mt-1 text-muted">Se precisar, peça para a diretoria liberar em Usuários.</p>
    </div>
  );
}

function Sidebar({ onNav, onPassword }: { onNav?: () => void; onPassword: () => void }) {
  const { role } = useStore();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const items = NAV.filter((n) => canSee(role, user?.hidden, n.to));
  return (
    <div className="flex h-full flex-col bg-side text-white/70">
      <div className="flex justify-center px-6 pb-5 pt-6"><Logo className="h-auto w-[170px]" /></div>
      <div className="sunset mx-6 h-px opacity-70" aria-hidden="true" />
      <nav className="flex-1 overflow-y-auto p-3" aria-label="Menu principal">
        {items.map((n, i) => (
          <div key={n.to}>
            {n.section && n.section !== items[i - 1]?.section && (
              <p className="mb-1 mt-4 px-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent/70">{n.section}</p>
            )}
            <NavLink to={n.to} end={n.to === '/'} onClick={onNav}
              className={({ isActive }) => clsx('group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition',
                isActive ? 'bg-accent/15 font-semibold text-accent' : 'font-medium hover:bg-white/5 hover:text-white')}>
              {({ isActive }) => (<>
                <n.icon className={clsx('h-[18px] w-[18px] shrink-0', isActive ? 'text-accent' : 'text-white/45 group-hover:text-white')} />
                <span className="flex-1">{n.label}</span>
              </>)}
            </NavLink>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <span className="sunset flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[#1c1814]">{initials(user?.name ?? '')}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-white/50">{user?.role}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={onPassword} className="flex items-center justify-center gap-1.5 rounded-md bg-white/5 py-2 text-xs font-medium hover:bg-white/10 hover:text-white">
            <KeyRound className="h-3.5 w-3.5" /> Minha senha
          </button>
          <button onClick={() => { navigate('/'); logout(); }} className="flex items-center justify-center gap-1.5 rounded-md bg-white/5 py-2 text-xs font-medium hover:bg-white/10 hover:text-accent">
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Layout() {
  const { role, ready, loadError, syncError, dismissSyncError } = useStore();
  const { user } = useAuth();
  const [pw, setPw] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const n = NAV.find((x) => matches(x.to, pathname));
    document.title = n ? `${n.title} · Espaço Sunset` : 'Espaço Sunset CRM';
  }, [pathname]);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block"><Sidebar onPassword={() => setPw(true)} /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <div className="absolute inset-y-0 left-0 w-72" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-4 z-10 text-white/60 hover:text-white" onClick={() => setOpen(false)} aria-label="Fechar menu"><X /></button>
            <Sidebar onNav={() => setOpen(false)} onPassword={() => { setOpen(false); setPw(true); }} />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-card/95 px-4 backdrop-blur sm:px-6">
          <img src="/brand/logo-escuro.png" alt="" className="h-8 w-auto lg:hidden" />
          <button className="btn-ghost h-9 px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu className="h-5 w-5" /></button>
          <p className="min-w-0 flex-1 truncate text-sm text-muted">Olá, <b className="text-fg">{user?.name}</b> · {role}</p>
        </header>
        {syncError && (
          <div role="alert" className="flex items-center justify-between gap-3 bg-danger px-4 py-2 text-sm text-white sm:px-6">
            <span>{syncError} A tela foi atualizada com o que está salvo.</span>
            <button className="shrink-0 font-semibold underline" onClick={dismissSyncError}>Fechar</button>
          </div>
        )}
        <main className="min-w-0 flex-1 p-4 pb-16 sm:p-6">
          {loadError ? (
            <div className="card mx-auto max-w-xl p-6 text-sm">
              <h1 className="card-title mb-2 text-danger">Não foi possível carregar os dados</h1>
              <p>{loadError}</p>
            </div>
          ) : !ready ? (
            <p className="py-24 text-center text-sm text-muted">Carregando dados…</p>
          ) : <ScreenLock><Outlet /></ScreenLock>}
        </main>
        <Modal open={pw} title="Trocar minha senha" onClose={() => setPw(false)}>
          <ChangePassword onDone={() => setPw(false)} />
        </Modal>
      </div>
    </div>
  );
}
