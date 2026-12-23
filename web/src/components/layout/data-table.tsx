import { SearchX } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterChips, SearchField } from '@/components/ui/inputs';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination, Table, type Column } from '@/components/ui/table';
import { useTableParams } from '@/hooks/use-table-params';
import { applyTableQuery } from '@/lib/table-query';

import styles from './data-table.module.css';

export type TableFilter<T> = { value: string; label: string; test: (row: T) => boolean };

/**
 * Searchable, filterable, sortable, paginated table whose state lives in the URL
 * (`q`, `filter`, `sort`, `dir`, `page`). Chip counts reflect the current search.
 */
export function DataTable<T>({
  caption,
  rows,
  columns,
  rowKey,
  rowHref,
  filters,
  defaultFilter = 'all',
  searchText,
  searchLabel,
  sorters,
  defaultSort,
  noun,
  toolbarExtra,
}: {
  caption: string;
  rows: readonly T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  filters: TableFilter<T>[];
  defaultFilter?: string;
  searchText: (row: T) => string;
  searchLabel: string;
  sorters: Record<string, (a: T, b: T) => number>;
  defaultSort: { key: string; dir: 'asc' | 'desc' };
  /** Plural noun for the empty state, e.g. "members". */
  noun: string;
  toolbarExtra?: ReactNode;
}) {
  const t = useTableParams({ sort: defaultSort.key, dir: defaultSort.dir, filter: defaultFilter });
  const filterMap = Object.fromEntries(filters.map((f) => [f.value, f.test]));
  const known = filters.some((f) => f.value === t.query.filter);
  const query = known ? t.query : { ...t.query, filter: defaultFilter };
  const result = applyTableQuery(rows, query, { filters: filterMap, searchText, sorters });
  const narrowed = query.q || query.filter !== defaultFilter;

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <FilterChips
          label={`Filter ${noun}`}
          options={filters.map((f) => ({ value: f.value, label: f.label, count: result.counts[f.value] }))}
          value={query.filter}
          onChange={t.setFilter}
        />
        <div className={styles.right}>
          <SearchField className={styles.search} label={searchLabel} placeholder={searchLabel} value={query.q} onChange={t.setSearch} />
          {toolbarExtra}
        </div>
      </div>
      <Table
        caption={`${caption}${result.total ? `, ${result.total} rows, page ${result.page} of ${result.pages}` : ''}`}
        columns={columns}
        rows={result.pageRows}
        rowKey={rowKey}
        rowHref={rowHref}
        sort={query.sort ? { key: query.sort, dir: query.dir } : undefined}
        onSort={t.toggleSort}
        empty={
          <EmptyState
            icon={SearchX}
            title={narrowed ? `No ${noun} match` : `No ${noun} yet`}
            description={
              narrowed
                ? query.q
                  ? `Nothing matches “${query.q}” with this filter.`
                  : 'Nothing in this view right now.'
                : undefined
            }
            action={
              narrowed ? (
                <Button size="sm" onClick={t.clear}>
                  Clear search and filters
                </Button>
              ) : undefined
            }
          />
        }
      />
      {result.total > 0 ? <Pagination page={result.page} pageSize={25} total={result.total} onPage={t.setPage} /> : null}
    </div>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className={styles.root} aria-busy="true">
      <span className="srOnly" role="status">
        Loading…
      </span>
      <div className={styles.toolbar}>
        <div style={{ display: 'flex', gap: 6 }}>
          {[72, 88, 96, 80].map((w) => (
            <Skeleton key={w} width={w} height={32} radius="var(--radius-pill)" />
          ))}
        </div>
        <Skeleton width={280} height={40} />
      </div>
      <div className={styles.skeletonWrap}>
        <div className={styles.skeletonHead} />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={styles.skeletonRow}>
            <span className={styles.skeletonName}>
              <Skeleton width={32} height={32} radius="50%" />
              <Skeleton width="60%" height={14} />
            </span>
            <Skeleton width="70%" />
            <Skeleton width="50%" />
            <Skeleton width="60%" />
            <Skeleton width="40%" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Page-level skeleton for stat cards + a table. `stats` = true for 3, or a number. */
export function TableTabsSkeleton({ stats = false }: { stats?: boolean | number }) {
  const n = stats === true ? 3 : stats === false ? 0 : stats;
  return (
    <div className={styles.root}>
      {n > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: 'var(--gutter)' }}>
          {Array.from({ length: n }, (_, i) => (
            <Skeleton key={i} height={132} radius="var(--radius-lg)" />
          ))}
        </div>
      ) : null}
      <TableSkeleton />
    </div>
  );
}
