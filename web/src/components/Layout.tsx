import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth, useSession } from '../auth/AuthContext';
import { roleLabels } from '../labels';
import { isBackOffice } from '../rules';
import { Icon, Logo, type IconName } from './Icon';

function Item({ to, icon, children }: { to: string; icon: IconName; children: string }) {
  return <NavLink to={to}><Icon name={icon} size={22} /><span>{children}</span></NavLink>;
}

const REGISTRY_PATHS = ['/motoristas', '/veiculos', '/usuarios'];

/**
 * No computador, um trilho de ícones com nome e tudo à vista. No celular, uma barra no pé da tela com cinco itens: os cadastros,
 * que se usam menos, ficam atrás de "Mais".
 */
function Navigation({ admin }: { admin: boolean }) {
  const { pathname, key } = useLocation();
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [key]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => { if (!more.current?.contains(event.target as Node)) setOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <nav aria-label="Principal">
      <Item to="/painel" icon="dashboard">Painel</Item>
      <Item to="/rotas" icon="routes">Rotas</Item>
      <Item to="/planejar" icon="plan">Planejar</Item>
      <Item to="/entregas" icon="deliveries">Entregas</Item>
      <div className="nav-more" ref={more}>
        <button type="button" ref={button} className={REGISTRY_PATHS.includes(pathname) ? 'active' : ''} aria-expanded={open}
                aria-controls="nav-registry" onClick={() => setOpen(!open)}>
          <Icon name="more" size={22} /><span>Mais</span>
        </button>
        <div id="nav-registry" className={`nav-registry${open ? ' open' : ''}`}>
          <p>Cadastros</p>
          <Item to="/motoristas" icon="drivers">Motoristas</Item>
          <Item to="/veiculos" icon="vehicles">Veículos</Item>
          {admin && <Item to="/usuarios" icon="users">Usuários</Item>}
        </div>
      </div>
    </nav>
  );
}

export function Layout() {
  const { logout, demo } = useAuth();
  const { role } = useSession();
  const backOffice = isBackOffice(role);

  return (
    // O motorista tem uma tela só, sem menu.
    <div className={`app${backOffice ? ' app-office' : ''}`}>
      <header className="topbar">
        <Logo />
        {backOffice && <Navigation admin={role === 'ADMIN'} />}
        <div className="topbar-account">
          {/* A conta só serve para trocar a senha, e ninguém tem a senha da demonstração. */}
          {demo === false && (
            <NavLink to="/conta" title={roleLabels[role]} aria-label="Conta"><Icon name="account" size={22} /><span>Conta</span></NavLink>
          )}
          <button type="button" onClick={logout} title="Sair" aria-label="Sair"><Icon name="logout" size={22} /><span>Sair</span></button>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
