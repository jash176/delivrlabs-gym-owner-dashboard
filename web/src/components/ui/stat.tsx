import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { CountUp } from './count-up';
import styles from './stat.module.css';

/** Label + big display number (counts up) + optional meta line. */
export function Stat({
  label,
  value,
  format,
  icon: Icon,
  meta,
  footer,
  size = 'display2',
}: {
  label: string;
  value: number;
  format: (n: number) => string;
  icon?: LucideIcon;
  meta?: ReactNode;
  /** Pinned to the bottom of the stat (e.g. a sparkline). */
  footer?: ReactNode;
  size?: 'display1' | 'display2' | 'display3';
}) {
  return (
    <div className={styles.stat}>
      <div className={styles.top}>
        {Icon ? (
          <span className={styles.iconWrap} aria-hidden>
            <Icon size={16} strokeWidth={2.2} />
          </span>
        ) : null}
        <span className="label">{label}</span>
      </div>
      <div className={`${size} ${styles.value}`}>
        <CountUp value={value} format={format} />
      </div>
      {meta ? <div className={`bodySm ${styles.meta}`}>{meta}</div> : null}
      {footer ? <div className={styles.foot}>{footer}</div> : null}
    </div>
  );
}
