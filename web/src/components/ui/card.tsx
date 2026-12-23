import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';

import styles from './card.module.css';

type Padding = 'default' | 'compact' | 'flush';

const pad = (p: Padding) => (p === 'flush' ? styles.flush : p === 'compact' ? styles.compact : '');

/**
 * A static surface. It may contain buttons and links. For a card that is itself
 * a link, use <CardLink> — which must not contain any interactive children.
 */
export function Card({
  padding = 'default',
  className,
  as: Tag = 'section',
  children,
  ...rest
}: { padding?: Padding; as?: 'section' | 'div' | 'article' } & HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={[styles.card, pad(padding), className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}

/** Whole-card link. Children must be non-interactive (no nested buttons or links). */
export function CardLink({
  to,
  padding = 'default',
  className,
  children,
  ...rest
}: { to: string; padding?: Padding; className?: string; children: ReactNode; 'aria-label'?: string }) {
  return (
    <Link to={to} className={[styles.card, styles.link, pad(padding), className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Link>
  );
}

export function CardHeader({
  title,
  subtitle,
  actions,
  id,
  as: H = 'h2',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  id?: string;
  as?: 'h2' | 'h3';
}) {
  return (
    <header className={styles.header}>
      <div className={styles.headText}>
        <H className={styles.title} id={id}>
          {title}
        </H>
        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}

export function CardFooter({ children }: { children: ReactNode }) {
  return <footer className={styles.footer}>{children}</footer>;
}
