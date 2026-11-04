import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { configureClient } from '../api/client';
import { api } from '../api/resources';
import { isExpired, parseToken, type Session } from './token';

const STORAGE_KEY = 'routeops.token';

function restoreSession(): Session | null {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  const session = stored ? parseToken(stored) : null;
  return session && !isExpired(session) ? session : null;
}

interface Auth {
  session: Session | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(restoreSession);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    configureClient({ token: null, onUnauthorized: () => {} });
    setSession(null);
  }, []);

  // Configura durante a renderização para o token já valer nas requisições disparadas pelos filhos.
  configureClient({ token: session?.token ?? null, onUnauthorized: logout });

  const login = useCallback(async (email: string, password: string) => {
    const { accessToken } = await api.login(email, password);
    const parsed = parseToken(accessToken);
    if (!parsed) throw new Error('A API devolveu um token inválido');
    sessionStorage.setItem(STORAGE_KEY, accessToken);
    setSession(parsed);
  }, []);

  const value = useMemo(() => ({ session, login, logout }), [session, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth precisa estar dentro de AuthProvider');
  return auth;
}

/** Sessão garantida: use apenas em telas que ficam atrás do login. */
export function useSession(): Session {
  const { session } = useAuth();
  if (!session) throw new Error('Tela protegida renderizada sem sessão');
  return session;
}
