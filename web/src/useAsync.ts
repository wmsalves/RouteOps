import { useCallback, useEffect, useRef, useState } from 'react';

/** Repete a ação enquanto a tela está aberta. */
export function useInterval(action: () => void, milliseconds: number) {
  const latest = useRef(action);
  latest.current = action;

  useEffect(() => {
    const timer = setInterval(() => latest.current(), milliseconds);
    return () => clearInterval(timer);
  }, [milliseconds]);
}

/** `load` recebe verdadeiro quando já há dados na tela, ou seja, quando está só atualizando. */
export function useAsync<T>(load: (updating: boolean) => Promise<T>, dependencies: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);
  const loaded = useRef(false);

  const run = useCallback(load, dependencies);

  /** Não lança: devolve falso quando a leitura falhou. */
  const reload = useCallback(async (): Promise<boolean> => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const result = await run(loaded.current);
      // Ignora respostas antigas: trocar de filtro rápido não pode mostrar o resultado anterior.
      if (requestId === latestRequest.current) {
        loaded.current = true;
        setData(result);
        setError(null);
      }
      return true;
    } catch (failure) {
      if (requestId === latestRequest.current) setError((failure as Error).message);
      return false;
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}
