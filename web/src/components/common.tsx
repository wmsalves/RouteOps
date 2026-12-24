import { useState, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import type { Page } from '../api/types';
import { Icon, type IconName } from './Icon';

export function ErrorMessage({ message }: { message: string | null }) {
  return message ? <p className="error" role="alert">{message}</p> : null;
}

/** O que `useAsync` devolve e este aviso usa. */
interface Loadable { error: string | null; reload: () => Promise<boolean> }

/** Algo da tela não carregou: diz o motivo e deixa tentar de novo ali mesmo, sem perder o que já está na página. */
export function LoadError({ loads }: { loads: Loadable[] }) {
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const failed = loads.filter(({ error }) => error !== null);
  if (failed.length === 0) return null;

  async function retry() {
    if (busy) return;
    setBusy(true);
    await Promise.all(failed.map(({ reload }) => reload()));
    setBusy(false);
    setAttempts((count) => count + 1);
  }

  return (
    <div className="load-error">
      {/* A chave recria o aviso a cada tentativa, para o leitor de tela repetir o motivo se ele continuar. */}
      <ErrorMessage key={attempts} message={failed[0].error} />
      {/* Sem `disabled`, que tiraria o foco de quem usa o teclado. */}
      <button type="button" aria-disabled={busy} onClick={() => void retry()}>{busy ? 'Tentando…' : 'Tentar de novo'}</button>
    </div>
  );
}

/** Lista sem nada para mostrar, com a saída: cadastrar o primeiro item ou limpar o filtro. */
export function EmptyList({ message, action, onAction }: { message: string; action?: string; onAction?: () => void }) {
  return (
    <div className="block empty-routes">
      <p>{message}</p>
      {action && <button type="button" onClick={onAction}>{action}</button>}
    </div>
  );
}

export function describeError(failure: unknown): string {
  if (failure instanceof ApiError && Object.keys(failure.fieldErrors).length > 0) {
    const fields = Object.entries(failure.fieldErrors).map(([field, message]) => `${field}: ${message}`);
    return `${failure.message} (${fields.join('; ')})`;
  }
  return (failure as Error).message;
}

/** Executa uma ação da API, guardando o erro e bloqueando o botão enquanto ela não termina. */
export function useAction(describe: (failure: unknown) => string = describeError) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(describe(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { error, busy, run };
}

export function Pagination({ page, onChange }: { page: Page<unknown>; onChange: (page: number) => void }) {
  if (page.totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Paginação">
      <button type="button" disabled={page.first} onClick={() => onChange(page.page - 1)}>Anterior</button>
      <span>Página {page.page + 1} de {page.totalPages}</span>
      <button type="button" disabled={page.last} onClick={() => onChange(page.page + 1)}>Próxima</button>
    </nav>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function StatusBadge({ status, label, icon }: { status: string; label: string; icon?: IconName }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{icon && <Icon name={icon} size={14} />}{label}</span>;
}

export function PageHeader({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {note && <p className="muted">{note}</p>}
      </div>
      {action}
    </header>
  );
}
