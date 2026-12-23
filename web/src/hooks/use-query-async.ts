import { useQuery } from '@tanstack/react-query';

import type { AsyncState } from './use-async';

/**
 * TanStack Query behind the same `{status, data, error, retry}` shape the screens already use.
 * `loading` only while there is nothing to show; a failed background refresh keeps the cached
 * data on screen instead of replacing it with an error.
 */
export function useQueryAsync<T>(key: readonly unknown[], fn: () => Promise<T>): AsyncState<T> {
  const q = useQuery({ queryKey: key, queryFn: fn });
  const retry = () => void q.refetch();
  if (q.data !== undefined) return { status: 'success', data: q.data, error: undefined, retry };
  if (q.isError) return { status: 'error', data: undefined, error: q.error instanceof Error ? q.error : new Error(String(q.error)), retry };
  return { status: 'loading', data: undefined, error: undefined, retry };
}
