import { useCallback, useSyncExternalStore } from 'react';

/** Live `matchMedia` subscription (e.g. `(min-width: 1280px)`). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const usePrefersDark = () => useMediaQuery('(prefers-color-scheme: dark)');
export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');
/** ≥1280px: three-column dashboard and the attendance heatmap. */
export const useWide = () => useMediaQuery('(min-width: 1280px)');
