import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    expect(error.message).toBe('O sistema não respondeu. Tente de novo em instantes.');
    expect((await toApiError(new Response('<html>', { status: 413 }))).message).toBe('Não foi possível concluir. Tente de novo.');
  });

  it('troca o texto em inglês de uma falha interna, mas mantém o que tem tradução', async () => {
    const failed = (detail: string) => toApiError(new Response(JSON.stringify({ detail }), { status: 503 }));

    expect((await failed('Service Unavailable')).message).toBe('O sistema não respondeu. Tente de novo em instantes.');
    expect((await failed('Address search did not respond')).message)
      .toBe('A busca de endereço não respondeu. Tente de novo ou marque o destino no mapa.');
  });

  it('explica a falta de rede sem termos técnicos', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });

    await expect(request('/a', { anonymous: true })).rejects
      .toMatchObject({ status: 0, message: 'Sem conexão com o sistema. Confira a internet e tente de novo.' });
    vi.unstubAllGlobals();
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

describe('prazo da resposta', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('desiste do pedido quando o prazo vence', async () => {
    const fetch = vi.fn((_path: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(new Error('cancelado')));
    }));
    vi.stubGlobal('fetch', fetch);

    const result = expect(request('/a', { timeoutMs: 1000 })).rejects.toMatchObject({ status: 408 });
    await vi.advanceTimersByTimeAsync(999);
    expect(fetch.mock.calls[0][1].signal!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await result;
    expect(fetch.mock.calls[0][1].signal!.aborted).toBe(true);
  });

  it('não envia o pedido depois do prazo quando a renovação do acesso demora', async () => {
    let renewed = (_token: string) => {};
    configureClient({
      token: 'vencido', renew: () => new Promise((resolve) => { renewed = resolve; }), onUnauthorized: () => {},
    });
    const executed: string[] = [];
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
      init.signal!.throwIfAborted();
      const accepted = (init.headers as Record<string, string>).Authorization === 'Bearer novo';
      if (accepted) executed.push(path);
      return new Response('{}', { status: accepted ? 200 : 401 });
    });

    const result = expect(request('/a', { timeoutMs: 1000 })).rejects.toMatchObject({ status: 408 });
    await vi.advanceTimersByTimeAsync(1000);
    await result;
    renewed('novo');
    await vi.advanceTimersByTimeAsync(0);

    expect(executed).toEqual([]);
  });

  it('não deixa o relógio correndo depois da resposta', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));

    await expect(request('/a', { timeoutMs: 1000 })).resolves.toEqual({});

    expect(vi.getTimerCount()).toBe(0);
  });
});
