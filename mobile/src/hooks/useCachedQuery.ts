import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { cacheOwner, getCached, isFresh, setCached } from '@/src/lib/localCache';

interface CachedQuery<T> {
  data: T | null;
  /** `data` ainda é da chave anterior (ex.: outro mês), porque a atual não tem cache. */
  isPrevious: boolean;
  /** Há uma busca em andamento, mesmo que `data` já esteja na tela. */
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Mostra na hora a última resposta salva e atualiza em segundo plano ao focar a aba ou trocar `key`.
 * Com `staleMs`, o foco não busca de novo enquanto a última resposta for mais nova que isso; `reload()` sempre busca.
 * `key` nula adia a busca. `fetcher` precisa ser estável (`useCallback`) e corresponder à `key`.
 */
export function useCachedQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  { staleMs = 0 }: { staleMs?: number } = {}
): CachedQuery<T> {
  const [fetched, setFetched] = useState<{ key: string; data: T } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!key) return;
    const id = ++requestId.current;
    const user = cacheOwner();
    setLoading(true);
    try {
      const data = await fetcher();
      if (id !== requestId.current || user !== cacheOwner()) return;
      setCached(key, data);
      setFetched({ key, data });
      setFailure(null);
    } catch (e) {
      if (id !== requestId.current) return;
      setFailure({ key, message: e instanceof Error ? e.message : 'Erro ao carregar' });
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [key, fetcher]);

  useFocusEffect(
    useCallback(() => {
      const saved = key !== null && isFresh(key, staleMs) ? getCached<T>(key) : null;
      if (key === null || saved === null) {
        void reload();
        return;
      }
      /* Outra tela pode ter atualizado esta chave depois da nossa última busca. */
      setFetched((current) => (current?.data === saved ? current : { key, data: saved }));
      setLoading(false);
    }, [key, reload, staleMs])
  );

  const current = key === null ? null : fetched?.key === key ? fetched.data : getCached<T>(key);

  return {
    data: current ?? fetched?.data ?? null,
    isPrevious: current === null && fetched !== null,
    loading,
    error: failure && failure.key === key ? failure.message : null,
    reload,
  };
}
