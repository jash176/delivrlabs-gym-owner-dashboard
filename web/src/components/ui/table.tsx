import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { Button } from './button';
import styles from './table.module.css';

export type SortDir = 'asc' | 'desc';
export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  align?: 'left' | 'right';
  width?: number | string;
  /** Drop the column on narrower screens (md < 1180px, sm < 960px). */
  hideBelow?: 'md' | 'sm';
};

const hideCls = (c: { hideBelow?: 'md' | 'sm' }) => (c.hideBelow === 'md' ? styles.hideMd : c.hideBelow === 'sm' ? styles.hideSm : undefined);

/**
 * Data table with a sticky header and sortable columns. Rows navigate to `rowHref`
 * on a mouse click; keyboard and screen-reader users use the real <Link> a column
 * renders (usually the name), so no interactive element is nested in another.
 */
export function Table<T>({
  caption,
  columns,
  rows,
  rowKey,
  rowHref,
  sort,
  onSort,
  onRowClick,
  empty,
  compact,
  stickyHeader = true,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  sort?: { key: string; dir: SortDir };
  onSort?: (key: string) => void;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  compact?: boolean;
  stickyHeader?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className={[styles.wrap, compact && styles.compact, !stickyHeader && styles.noHeaderStick].filter(Boolean).join(' ')}>
      <table className={styles.table}>
        <caption className="srOnly">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined;
              const Icon = active ? (sort.dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={[styles.th, c.align === 'right' && styles.alignRight, hideCls(c)].filter(Boolean).join(' ')}
                  style={{ width: c.width }}>
                  {c.sortable && onSort ? (
                    <button type="button" className={styles.sortBtn} onClick={() => onSort(c.key)}>
                      {c.header}
                      <Icon size={12} aria-hidden style={{ opacity: active ? 1 : 0.45 }} />
                    </button>
                  ) : (
                    <span className={styles.thInner}>{c.header}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const href = rowHref?.(row);
            return (
              <tr
                key={rowKey(row)}
                className={[styles.row, (href || onRowClick) && styles.clickable].filter(Boolean).join(' ')}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a,button,input,select,label')) return;
                  if (window.getSelection()?.toString()) return;
                  if (onRowClick) onRowClick(row);
                  else if (href) navigate(href);
                }}>
                {columns.map((c) => (
                  <td key={c.key} className={[styles.td, c.align === 'right' && styles.alignRight, hideCls(c)].filter(Boolean).join(' ')}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 ? empty : null}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className={styles.pager} aria-label="Pagination">
      <p className="bodySm muted tabular" aria-live="polite">
        {from}–{to} of {total}
      </p>
      <div className={styles.pagerButtons}>
        <Button size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" iconRight={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}

/** The link a row's primary cell should render (keyboard path to the detail page). */
export const rowLinkClass = styles.rowLink;
