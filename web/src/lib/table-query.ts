/** Pure sort / filter / search / paginate for URL-driven tables. */
export type TableQuery = { sort: string | null; dir: 'asc' | 'desc'; filter: string; q: string; page: number };

export const PAGE_SIZE = 25;

export function parseTableQuery(params: URLSearchParams, defaults: { sort?: string; dir?: 'asc' | 'desc'; filter?: string } = {}): TableQuery {
  const page = Number(params.get('page') ?? '1');
  const dir = params.get('dir');
  return {
    sort: params.get('sort') ?? defaults.sort ?? null,
    dir: dir === 'asc' || dir === 'desc' ? dir : (defaults.dir ?? 'asc'),
    filter: params.get('filter') ?? defaults.filter ?? 'all',
    q: params.get('q') ?? '',
    page: Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1,
  };
}

export function applyTableQuery<T>(
  rows: readonly T[],
  query: TableQuery,
  opts: {
    filters?: Record<string, (row: T) => boolean>;
    searchText?: (row: T) => string;
    sorters?: Record<string, (a: T, b: T) => number>;
    pageSize?: number;
  },
): { pageRows: T[]; total: number; page: number; pages: number; counts: Record<string, number> } {
  const pageSize = opts.pageSize ?? PAGE_SIZE;
  const needle = query.q.trim().toLowerCase();
  const searched = needle && opts.searchText ? rows.filter((r) => opts.searchText!(r).toLowerCase().includes(needle)) : [...rows];

  const counts: Record<string, number> = {};
  for (const [k, f] of Object.entries(opts.filters ?? {})) counts[k] = searched.filter(f).length;

  const filterFn = opts.filters?.[query.filter];
  const filtered = filterFn ? searched.filter(filterFn) : searched;

  const sorter = query.sort ? opts.sorters?.[query.sort] : undefined;
  if (sorter) filtered.sort((a, b) => (query.dir === 'asc' ? sorter(a, b) : sorter(b, a)));

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(query.page, pages);
  return { pageRows: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length, page, pages, counts };
}
