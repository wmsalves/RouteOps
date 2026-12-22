import { useEffect, useState } from 'react';

/** Devolve o valor só depois que ele para de mudar, para uma sequência de cliques virar uma única chamada. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
