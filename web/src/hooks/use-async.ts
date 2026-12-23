/** Mirrors mobile `src/hooks/use-async.ts` — keep behaviour identical. */
import { useCallback, useEffect, useRef, useState } from 'react';

export type AsyncState<T> =
  | { status: 'loading'; data: T | undefined; error: undefined; retry: () => void }
  | { status: 'error'; data: T | undefined; error: Error; retry: () => void }
  | { status: 'success'; data: T; error: undefined; retry: () => void };

type Settled<T> = { key: string; ok: true; data: T } | { key: string; ok: false; error: Error };

/**
 * Run `fn` whenever `key` changes (or on retry). Loading is derived from whether
 * the latest settled result belongs to the current key, so stale data never shows
 * as fresh and no state is set synchronously inside the effect.
 */
export function useAsync<T>(fn: () => Promise<T>, key: string): AsyncState<T> {
  const [nonce, setNonce] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  const requestKey = `${key}#${nonce}`;
  useEffect(() => {
    let cancelled = false;
    fnRef.current().then(
      (data) => !cancelled && setSettled({ key: requestKey, ok: true, data }),
      (error: unknown) =>
        !cancelled &&
        setSettled({ key: requestKey, ok: false, error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      cancelled = true;
    };
  }, [requestKey]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const previous = settled?.ok ? settled.data : undefined;

  if (!settled || settled.key !== requestKey) return { status: 'loading', data: previous, error: undefined, retry };
  if (!settled.ok) return { status: 'error', data: undefined, error: settled.error, retry };
  return { status: 'success', data: settled.data, error: undefined, retry };
}
