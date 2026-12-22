import { translateMessage } from './messages';

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** Converte uma resposta de erro da API (Problem Details) em ApiError, mesmo se o corpo não for JSON. */
export async function toApiError(response: Response): Promise<ApiError> {
  try {
    const problem = await response.json();
    return new ApiError(response.status, translateMessage(problem.detail ?? problem.title ?? 'Erro inesperado'), problem.errors ?? {});
  } catch {
    return new ApiError(response.status, 'Não foi possível falar com a API');
  }
}

let token: string | null = null;
/** Devolve o novo token, ou nulo quando a sessão terminou. Sem resposta da API, falha sem encerrar nada. */
let renew: () => Promise<string | null> = async () => null;
let onUnauthorized: () => void = () => {};
let renewing: Promise<string | null> | null = null;

export function configureClient(options: {
  token: string | null; renew: () => Promise<string | null>; onUnauthorized: () => void;
}) {
  token = options.token;
  renew = options.renew;
  onUnauthorized = options.onUnauthorized;
}

/** Uma renovação por vez: várias chamadas vencidas ao mesmo tempo esperam a mesma. */
function renewOnce(): Promise<string | null> {
  renewing ??= renew().finally(() => { renewing = null; });
  return renewing;
}

interface RequestOptions { method?: string; body?: unknown; anonymous?: boolean }

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const usedToken = options.anonymous ? null : token;
  let response = await send(path, options, usedToken);
  // Recusar o token é a primeira coisa que a API faz, então repetir o pedido não o executa duas vezes.
  if (response.status === 401 && usedToken) {
    // Outra chamada pode já ter renovado enquanto esta esperava a resposta.
    const current = token && token !== usedToken ? token : await renewOnce();
    if (current) {
      token = current;
      response = await send(path, options, current);
    }
    if (response.status === 401) onUnauthorized();
  }
  if (!response.ok) throw await toApiError(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function send(path: string, options: RequestOptions, authorization: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  // Um token vencido faria a API recusar até um endereço público.
  if (authorization) headers.Authorization = `Bearer ${authorization}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  try {
    return await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'Não foi possível falar com a API');
  }
}

export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
