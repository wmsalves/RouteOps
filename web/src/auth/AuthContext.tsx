import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, configureClient } from '../api/client';
import { api } from '../api/resources';
import type { DemoRole } from '../api/types';
import { isExpired, parseToken, type Session } from './token';

const STORAGE_KEY = 'routeops.token';
/** Fica marcado enquanto a API não confirma a saída, para a próxima visita não reabrir a sessão pelo cookie. */
const LEAVING_KEY = 'routeops.leaving';

/** Nulo quando não há sessão para renovar. Uma falha de rede é um erro, e não o fim da sessão. */
async function renewToken(): Promise<string | null> {
  try {
    return (await api.renewSession()).accessToken;
  } catch (failure) {
    if (failure instanceof ApiError && failure.status === 401) return null;
    throw failure;
  }
}

async function endSession(): Promise<void> {
  localStorage.setItem(LEAVING_KEY, '1');
  await api.logout();
  localStorage.removeItem(LEAVING_KEY);
}

function restoreSession(): Session | null {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  const session = stored ? parseToken(stored) : null;
  return session && !isExpired(session) ? session : null;
}

interface Auth {
  session: Session | null;
  /** Nulo enquanto a API não disse se esta é a demonstração pública. */
  demo: boolean | null;
  login: (email: string, password: string) => Promise<void>;
  loginToDemo: (role: DemoRole) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(restoreSession);
  const [demo, setDemo] = useState<boolean | null>(null);

  const closeSession = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    configureClient({ token: null, renew: async () => null, onUnauthorized: () => {} });
    setSession(null);
  }, []);

  const logout = useCallback(() => {
    closeSession();
    endSession().catch(() => {});
  }, [closeSession]);

  const openSession = useCallback((accessToken: string) => {
    const parsed = parseToken(accessToken);
    if (!parsed) throw new Error('Não foi possível entrar. Tente de novo.');
    sessionStorage.setItem(STORAGE_KEY, accessToken);
    setSession(parsed);
  }, []);

  const userId = session?.userId;
  const renew = useCallback(async () => {
    const renewed = await renewToken();
    // O cookie é do navegador: se outra pessoa entrou em outra aba, esta não pode virar a sessão dela.
    if (!renewed || parseToken(renewed)?.userId !== userId) return null;
    // A pessoa saiu enquanto a resposta não chegava.
    if (!sessionStorage.getItem(STORAGE_KEY)) return null;
    openSession(renewed);
    return renewed;
  }, [userId, openSession]);

  // Configura durante a renderização para o token já valer nas requisições disparadas pelos filhos.
  configureClient({ token: session?.token ?? null, renew, onUnauthorized: closeSession });

  useEffect(() => {
    async function start() {
      // Sem resposta, vale a entrada comum, que mostra o erro da API ao tentar entrar.
      const isDemo = await api.demoStatus().then(({ enabled }) => enabled, () => false);
      if (!isDemo) {
        try {
          if (localStorage.getItem(LEAVING_KEY)) await endSession();
          else if (!restoreSession()) {
            const renewed = await renewToken();
            if (renewed) openSession(renewed);
          }
        } catch {
          // Sem rede não dá para saber; a tela de entrada resolve.
        }
      }
      setDemo(isDemo);
    }
    void start();
  }, [openSession]);

  const login = useCallback(async (email: string, password: string) => {
    const { accessToken } = await api.login(email, password);
    localStorage.removeItem(LEAVING_KEY);
    openSession(accessToken);
  }, [openSession]);

  const loginToDemo = useCallback(async (role: DemoRole) => {
    openSession((await api.loginToDemo(role)).accessToken);
  }, [openSession]);

  const value = useMemo(() => ({ session, demo, login, loginToDemo, logout }),
    [session, demo, login, loginToDemo, logout]);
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
