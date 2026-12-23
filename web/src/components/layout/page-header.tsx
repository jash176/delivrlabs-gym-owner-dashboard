import { ArrowLeft } from 'lucide-react';
import { Children, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';

import styles from './page-header.module.css';

/** In-page header under the top bar: optional back link, a summary line and actions. */
export function PageHeader({
  back,
  title,
  description,
  actions,
}: {
  back?: { to: string; label: string };
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.header}>
      <div className={styles.text}>
        {back ? (
          <Link to={back.to} className={styles.back}>
            <ArrowLeft size={14} aria-hidden /> {back.label}
          </Link>
        ) : null}
        {title ? <h2 className="title1">{title}</h2> : null}
        {description ? <p className="bodySm muted">{description}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}

/** Vertical stack with the standard gutter. */
export function PageStack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={[styles.page, className].filter(Boolean).join(' ')}>{children}</div>;
}

/** Row of stat cards that wraps responsively. */
export function StatRow({ children, label }: { children: ReactNode; label?: string }) {
  const count = Math.min(4, Math.max(1, Children.count(children)));
  return (
    <div className={styles.stats} data-count={count} style={{ '--stat-cols': count } as CSSProperties} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  );
}
