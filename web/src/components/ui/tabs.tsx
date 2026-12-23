import { Link } from 'react-router';

import styles from './tabs.module.css';

/**
 * View switcher backed by a URL param (`?tab=`). These are links, not ARIA tabs:
 * each view is its own shareable address. Switching drops the other view's filters.
 */
export function ViewTabs<T extends string>({
  label,
  options,
  value,
  param = 'tab',
}: {
  label: string;
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  param?: string;
}) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {options.map((o) => (
        <Link key={o.value} to={`?${param}=${o.value}`} aria-current={o.value === value ? 'page' : undefined} className={styles.tab} replace>
          {o.label}
          {o.count !== undefined ? <span className={styles.count}>{o.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
