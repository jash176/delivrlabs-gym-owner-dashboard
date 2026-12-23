import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import type { MemberStatus } from '@/hooks/use-data';

import styles from './pill.module.css';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'neutral' | 'solid';

/** Small status label. Always carries text (and optionally an icon) so colour is never the only signal. */
export function Pill({
  tone = 'neutral',
  icon: Icon,
  dot,
  size = 'sm',
  children,
  className,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  dot?: boolean;
  size?: 'sm' | 'md';
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={[styles.pill, styles[tone], size === 'md' && styles.md, className].filter(Boolean).join(' ')}>
      {Icon ? <Icon size={12} strokeWidth={2.5} aria-hidden /> : dot ? <span className={styles.dot} aria-hidden /> : null}
      {children}
    </span>
  );
}

/** Numeric badge, e.g. on a nav item or bell. */
export function Badge({ tone = 'solid', children, label }: { tone?: Tone; children: ReactNode; label?: string }) {
  return (
    <span className={[styles.pill, styles.count, styles[tone]].join(' ')} aria-label={label}>
      {children}
    </span>
  );
}

const STATUS: Record<MemberStatus, { tone: Tone; label: string }> = {
  active: { tone: 'success', label: 'Active' },
  expiring: { tone: 'warning', label: 'Expiring' },
  overdue: { tone: 'danger', label: 'Overdue' },
  lapsed: { tone: 'neutral', label: 'Lapsed' },
};

export function StatusPill({ status }: { status: MemberStatus }) {
  const s = STATUS[status];
  return (
    <Pill tone={s.tone} dot>
      {s.label}
    </Pill>
  );
}
