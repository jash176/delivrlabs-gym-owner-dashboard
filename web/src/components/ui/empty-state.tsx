import { CircleAlert, Inbox, RotateCw, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from './button';
import styles from './states.module.css';

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={[styles.state, compact && styles.compact].filter(Boolean).join(' ')}>
      <span className={styles.stateIcon} aria-hidden>
        <Icon size={20} />
      </span>
      <div className={styles.stateText}>
        <p className="title2">{title}</p>
        {description ? <p className="bodySm muted">{description}</p> : null}
      </div>
      {action ? <div className={styles.actions}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  error,
  onRetry,
  compact,
}: {
  title?: string;
  error?: Error;
  onRetry?: () => void;
  compact?: boolean;
}) {
  return (
    <div role="alert" className={[styles.state, compact && styles.compact].filter(Boolean).join(' ')}>
      <span className={`${styles.stateIcon} ${styles.errorIcon}`} aria-hidden>
        <CircleAlert size={20} />
      </span>
      <div className={styles.stateText}>
        <p className="title2">{title}</p>
        <p className="bodySm muted">{error?.message ?? 'Please try again in a moment.'}</p>
      </div>
      {onRetry ? (
        <div className={styles.actions}>
          <Button icon={RotateCw} onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}
