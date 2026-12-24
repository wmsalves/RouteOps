import { useCallback, useEffect, useRef, useState } from 'react';

export function useAsync<T>(load: () => Promise<T>, dependencies: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latestRequest = useRef(0);

  const run = useCallback(load, dependencies);

  const reload = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    try {
      const result = await run();
      // Ignora respostas antigas: trocar de filtro rápido não pode mostrar o resultado anterior.
      if (requestId === latestRequest.current) {
        setData(result);
        setError(null);
      }
    } catch (failure) {
      if (requestId === latestRequest.current) setError((failure as Error).message);
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}
