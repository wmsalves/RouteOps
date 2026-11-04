import { describe, expect, it } from 'vitest';
import { isExpired, parseToken } from './token';

function tokenWith(claims: object): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `header.${payload}.signature`;
}

describe('parseToken', () => {
  it('lê usuário, perfil e expiração', () => {
    const token = tokenWith({ sub: 'user-1', role: 'DRIVER', exp: 2000 });

    expect(parseToken(token)).toEqual({ token, userId: 'user-1', role: 'DRIVER', expiresAt: 2_000_000 });
  });

  it('rejeita token malformado ou incompleto', () => {
    expect(parseToken('not-a-token')).toBeNull();
    expect(parseToken(tokenWith({ sub: 'user-1' }))).toBeNull();
  });
});

describe('isExpired', () => {
  it('considera expirado a partir do instante de expiração', () => {
    const session = { token: 't', userId: 'u', role: 'ADMIN' as const, expiresAt: 1000 };

    expect(isExpired(session, 999)).toBe(false);
    expect(isExpired(session, 1000)).toBe(true);
  });
});
