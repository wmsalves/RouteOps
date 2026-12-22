import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureClient, queryString, request, toApiError } from './client';

describe('toApiError', () => {
  it('usa o detalhe e os erros por campo do Problem Details', async () => {
    const response = new Response(JSON.stringify({ title: 'Bad', detail: 'Inválido', errors: { email: 'obrigatório' } }), { status: 400 });

    const error = await toApiError(response);

    expect(error.status).toBe(400);
    expect(error.message).toBe('Inválido');
    expect(error.fieldErrors).toEqual({ email: 'obrigatório' });
  });

  it('não falha quando o corpo não é JSON', async () => {
    const error = await toApiError(new Response('<html>', { status: 502 }));

    expect(error.status).toBe(502);
    expect(error.message).toBe('Não foi possível falar com a API');
  });
});

describe('renovação do acesso', () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Aceita só o token informado, como a API faz quando o anterior vence. */
  function apiAccepting(valid: string) {
    const fetch = vi.fn(async (_path: string, init: RequestInit) => {
      const accepted = (init.headers as Record<string, string>).Authorization === `Bearer ${valid}`;
      return new Response(JSON.stringify({ ok: accepted }), { status: accepted ? 200 : 401 });
    });
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  it('renova uma vez e repete todos os pedidos recusados', async () => {
    const fetch = apiAccepting('novo');
    const renew = vi.fn(async () => 'novo');
    const onUnauthorized = vi.fn();
    configureClient({ token: 'vencido', renew, onUnauthorized });

    await expect(Promise.all([request('/a'), request('/b')])).resolves.toEqual([{ ok: true }, { ok: true }]);

    expect(renew).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('encerra quando a sessão terminou', async () => {
    apiAccepting('novo');
    const onUnauthorized = vi.fn();
    configureClient({ token: 'vencido', renew: async () => null, onUnauthorized });

    await expect(request('/a')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('não encerra a sessão por falta de rede', async () => {
    apiAccepting('novo');
    const onUnauthorized = vi.fn();
    configureClient({ token: 'vencido', renew: async () => { throw new Error('sem rede'); }, onUnauthorized });

    await expect(request('/a')).rejects.toThrow('sem rede');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('não renova por uma senha errada', async () => {
    apiAccepting('novo');
    const renew = vi.fn(async () => 'novo');
    configureClient({ token: 'vencido', renew, onUnauthorized: () => {} });

    await expect(request('/login', { method: 'POST', anonymous: true })).rejects.toMatchObject({ status: 401 });
    expect(renew).not.toHaveBeenCalled();
  });
});

describe('queryString', () => {
  it('omite filtros vazios', () => {
    expect(queryString({ page: 0, status: '', priority: undefined })).toBe('?page=0');
    expect(queryString({ status: '' })).toBe('');
  });
});
