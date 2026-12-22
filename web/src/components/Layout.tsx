import { NavLink, Outlet } from 'react-router-dom';
import { useAuth, useSession } from '../auth/AuthContext';
import { roleLabels } from '../labels';
import { isBackOffice } from '../rules';
import { Icon, Logo, type IconName } from './Icon';

function Item({ to, icon, children, highlight = false }: { to: string; icon: IconName; children: string; highlight?: boolean }) {
  return (
    <NavLink to={to} className={({ isActive }) => `${highlight ? 'highlight' : ''}${isActive ? ' active' : ''}`}>
      <Icon name={icon} size={22} />{children}
    </NavLink>
  );
}

export function Layout() {
  const { logout, demo } = useAuth();
  const { role } = useSession();
  const backOffice = isBackOffice(role);

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        {/* No celular, este menu vira uma barra no pé da tela. */}
        <nav aria-label="Principal">
          {backOffice && <Item to="/painel" icon="dashboard">Painel</Item>}
          <Item to="/rotas" icon="routes">Rotas</Item>
          <Item to="/entregas" icon="deliveries">Entregas</Item>
          {backOffice && <Item to="/motoristas" icon="drivers">Motoristas</Item>}
          {backOffice && <Item to="/veiculos" icon="vehicles">Veículos</Item>}
          {role === 'ADMIN' && <Item to="/usuarios" icon="users">Usuários</Item>}
          {backOffice && <Item to="/planejar" icon="plan" highlight>Planejar</Item>}
        </nav>
        <div className="topbar-account">
          {/* A conta só serve para trocar a senha, e ninguém tem a senha da demonstração. */}
          {demo === false && (
            <NavLink to="/conta" title={roleLabels[role]} aria-label="Conta"><Icon name="account" size={22} /></NavLink>
          )}
          <button type="button" onClick={logout} title="Sair" aria-label="Sair"><Icon name="logout" size={22} /></button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
