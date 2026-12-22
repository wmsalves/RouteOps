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
let onUnauthorized: () => void = () => {};

export function configureClient(options: { token: string | null; onUnauthorized: () => void }) {
  token = options.token;
  onUnauthorized = options.onUnauthorized;
}

export async function request<T>(path: string, options: { method?: string; body?: unknown; anonymous?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  // Um token vencido faria a API recusar até um endereço público.
  if (token && !options.anonymous) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'Não foi possível falar com a API');
  }

  if (!response.ok) {
    // Só encerra a sessão se havia um token: sem ele, o 401 é apenas uma senha incorreta no login.
    if (response.status === 401 && token && !options.anonymous) onUnauthorized();
    throw await toApiError(response);
  }
  return response.json() as Promise<T>;
}

export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
