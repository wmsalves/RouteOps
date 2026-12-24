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

const SYSTEM_FAILED = 'O sistema não respondeu. Tente de novo em instantes.';

/** Converte uma resposta de erro da API (Problem Details) em ApiError, mesmo se o corpo não for JSON. */
export async function toApiError(response: Response): Promise<ApiError> {
  try {
    const problem = await response.json();
    const original = problem.detail ?? problem.title ?? 'Erro inesperado';
    const message = translateMessage(original);
    // Sem tradução, a falha é interna e o texto em inglês não ajuda quem está na tela.
    return new ApiError(response.status, response.status >= 500 && message === original ? SYSTEM_FAILED : message, problem.errors ?? {});
  } catch {
    return new ApiError(response.status, response.status >= 500 ? SYSTEM_FAILED : 'Não foi possível concluir. Tente de novo.');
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

interface RequestOptions { method?: string; body?: unknown; anonymous?: boolean; timeoutMs?: number }

/** Sem `timeoutMs`, espera o quanto for preciso. Vencido o prazo, falha com 408, mas a API pode ter executado o pedido. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (options.timeoutMs === undefined) return perform<T>(path, options);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError(408, 'A resposta demorou demais. Tente de novo.'));
      // Também impede que o pedido saia depois do prazo, se ainda estava renovando o acesso.
      controller.abort();
    }, options.timeoutMs);
  });
  try {
    return await Promise.race([perform<T>(path, options, controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

async function perform<T>(path: string, options: RequestOptions, signal?: AbortSignal): Promise<T> {
  const usedToken = options.anonymous ? null : token;
  let response = await send(path, options, usedToken, signal);
  // Recusar o token é a primeira coisa que a API faz, então repetir o pedido não o executa duas vezes.
  if (response.status === 401 && usedToken) {
    // Outra chamada pode já ter renovado enquanto esta esperava a resposta.
    const current = token && token !== usedToken ? token : await renewOnce();
    if (current) {
      token = current;
      response = await send(path, options, current, signal);
    }
    if (response.status === 401) onUnauthorized();
  }
  if (!response.ok) throw await toApiError(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function send(path: string, options: RequestOptions, authorization: string | null, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = {};
  // Um token vencido faria a API recusar até um endereço público.
  if (authorization) headers.Authorization = `Bearer ${authorization}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  try {
    return await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão com o sistema. Confira a internet e tente de novo.');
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
