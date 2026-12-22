import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, useSession } from './auth/AuthContext';
import { Layout } from './components/Layout';
import { AccountPage } from './pages/AccountPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { DriversPage, VehiclesPage } from './pages/FleetPages';
import { LoginPage } from './pages/LoginPage';
import { PlanningPage } from './pages/PlanningPage';
import { DriverPage } from './pages/DriverPage';
import { RoutePlansPage } from './pages/RoutePlansPage';
import { TrackingPage } from './pages/TrackingPage';
import { UsersPage } from './pages/UsersPage';
import { isBackOffice } from './rules';

function BackOfficeOnly({ children }: { children: ReactNode }) {
  const { role } = useSession();
  return isBackOffice(role) ? children : <Navigate to="/rotas" replace />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { role } = useSession();
  return role === 'ADMIN' ? children : <Navigate to="/painel" replace />;
}

/** O motorista e a operação usam o mesmo endereço, cada um com a sua tela. */
function Routing() {
  const { role } = useSession();
  return isBackOffice(role) ? <RoutePlansPage /> : <DriverPage />;
}

function AppRoutes() {
  const { session } = useAuth();
  if (!session) return <LoginPage />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/painel" element={<BackOfficeOnly><DashboardPage /></BackOfficeOnly>} />
        <Route path="/planejar" element={<BackOfficeOnly><PlanningPage /></BackOfficeOnly>} />
        <Route path="/entregas" element={<BackOfficeOnly><DeliveriesPage /></BackOfficeOnly>} />
        <Route path="/rotas" element={<Routing />} />
        <Route path="/motoristas" element={<BackOfficeOnly><DriversPage /></BackOfficeOnly>} />
        <Route path="/veiculos" element={<BackOfficeOnly><VehiclesPage /></BackOfficeOnly>} />
        <Route path="/usuarios" element={<AdminOnly><UsersPage /></AdminOnly>} />
        <Route path="/conta" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/painel" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/rastreio/:code" element={<TrackingPage />} />
          <Route path="*" element={<AppRoutes />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
