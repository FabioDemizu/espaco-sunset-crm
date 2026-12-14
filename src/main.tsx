import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import './index.css';
import { StoreProvider, useStore } from './lib/store';
import { AuthProvider, useAuth } from './lib/auth';
import type { Role } from './lib/types';
import Login, { FirstAccess } from './pages/Login';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Agenda from './pages/Agenda';
import Funil from './pages/Funil';
import Orcamentos, { OrcamentoForm } from './pages/Orcamentos';
import Servicos from './pages/Servicos';
import Estoque from './pages/Estoque';
import Checklist from './pages/Checklist';
import Contratos, { ContratoForm } from './pages/Contratos';
import Clientes, { ClienteDetalhe } from './pages/Clientes';
import Contas from './pages/Contas';
import FluxoCaixa from './pages/FluxoCaixa';
import Fornecedores from './pages/Fornecedores';
import Configuracoes from './pages/Configuracoes';
import Usuarios from './pages/Usuarios';
import { Empty } from './components/ui';

function Guard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role } = useStore();
  return roles.includes(role) ? children : <Empty>Seu perfil ({role}) não tem acesso a esta área.</Empty>;
}

function Gate({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Carregando…</div>;
  if (!user) return <Login />;
  if (user.mustChangePassword) return <FirstAccess />;
  return children;
}

function NotFound() {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <h1 className="font-display text-7xl font-bold">404</h1>
      <p className="mt-2 text-sm text-muted">Página não encontrada.</p>
      <Link to="/" className="mt-6 text-sm font-semibold text-primary">Voltar ao Painel</Link>
    </div>
  );
}

const FIN: Role[] = ['Financeiro', 'Diretoria'];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Gate>
          <StoreProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="funil" element={<Funil />} />
                <Route path="orcamentos" element={<Orcamentos />} />
                <Route path="orcamentos/:id" element={<OrcamentoForm />} />
                <Route path="servicos" element={<Servicos />} />
                <Route path="agenda" element={<Agenda />} />
                <Route path="contratos" element={<Contratos />} />
                <Route path="contratos/:id" element={<ContratoForm />} />
                <Route path="clientes" element={<Clientes />} />
                <Route path="clientes/:id" element={<ClienteDetalhe />} />
                <Route path="checklist" element={<Checklist />} />
                <Route path="estoque" element={<Estoque />} />
                <Route path="fornecedores" element={<Fornecedores />} />
                <Route path="contas-receber" element={<Guard roles={FIN}><Contas key="r" kind="receber" /></Guard>} />
                <Route path="contas-pagar" element={<Guard roles={FIN}><Contas key="p" kind="pagar" /></Guard>} />
                <Route path="fluxo-caixa" element={<Guard roles={FIN}><FluxoCaixa /></Guard>} />
                <Route path="configuracoes" element={<Guard roles={['Diretoria']}><Configuracoes /></Guard>} />
                <Route path="usuarios" element={<Guard roles={['Diretoria']}><Usuarios /></Guard>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </StoreProvider>
        </Gate>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
