import { QueryClient } from '@tanstack/react-query';

/**
 * One cache for the whole app. Data stays "fresh" for a minute, so moving between
 * tabs shows cached pages instantly and only refreshes quietly in the background.
 * Every key starts with the gym id, so one invalidation after a write refreshes
 * everything that derives from the same data.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, gcTime: 10 * 60_000, retry: 1, retryDelay: 400, refetchOnWindowFocus: false },
  },
});
