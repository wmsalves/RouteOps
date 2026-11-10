import { NavLink, Outlet } from 'react-router-dom';
import { useAuth, useSession } from '../auth/AuthContext';
import { roleLabels } from '../labels';
import { isBackOffice } from '../rules';

export function Layout() {
  const { logout } = useAuth();
  const { role } = useSession();

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">RouteOps</strong>
        <nav aria-label="Principal">
          <NavLink to="/entregas">Entregas</NavLink>
          <NavLink to="/planos">Planos de rota</NavLink>
          {isBackOffice(role) && <NavLink to="/motoristas">Motoristas</NavLink>}
          {isBackOffice(role) && <NavLink to="/veiculos">Veículos</NavLink>}
          {role === 'ADMIN' && <NavLink to="/usuarios">Usuários</NavLink>}
        </nav>
        <div className="account">
          <NavLink to="/conta">{roleLabels[role]}</NavLink>
          <button type="button" onClick={logout}>Sair</button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
