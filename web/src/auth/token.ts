import type { Role } from '../api/types';

export interface Session {
  token: string;
  userId: string;
  role: Role;
  expiresAt: number;
}

/**
 * Lê o token apenas para adaptar a interface ao perfil. Quem garante as permissões é a API,
 * que valida a assinatura; alterar o token no navegador não concede nenhum acesso.
 */
export function parseToken(token: string): Session | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof claims.sub !== 'string' || typeof claims.role !== 'string' || typeof claims.exp !== 'number') {
      return null;
    }
    return { token, userId: claims.sub, role: claims.role as Role, expiresAt: claims.exp * 1000 };
  } catch {
    return null;
  }
}

export function isExpired(session: Session, now = Date.now()): boolean {
  return session.expiresAt <= now;
}
