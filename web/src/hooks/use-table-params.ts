import { useSearchParams } from 'react-router';

import { parseTableQuery, type TableQuery } from '@/lib/table-query';

/** Sort, filter, search and page live in the URL so every view is shareable. */
export function useTableParams(defaults: { sort?: string; dir?: 'asc' | 'desc'; filter?: string } = {}) {
  const [params, setParams] = useSearchParams();
  const query = parseTableQuery(params, defaults);

  const update = (patch: Partial<Record<keyof TableQuery, string | number | null>>, resetPage = true) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '' || v === undefined) next.delete(k);
          else next.set(k, String(v));
        }
        if (resetPage && !('page' in patch)) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  return {
    query,
    setSearch: (q: string) => update({ q }),
    setFilter: (filter: string) => update({ filter: filter === (defaults.filter ?? 'all') ? null : filter }),
    setPage: (page: number) => update({ page: page <= 1 ? null : page }, false),
    clear: () => update({ q: null, filter: null }),
    toggleSort: (key: string) =>
      update({ sort: key, dir: query.sort === key && query.dir === 'asc' ? 'desc' : 'asc' }),
  };
}
