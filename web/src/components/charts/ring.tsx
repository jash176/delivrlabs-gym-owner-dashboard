import type { ReactNode } from 'react';

import styles from './charts.module.css';

/** Progress ring (0–1) with optional centre content. */
export function Ring({
  value,
  size = 96,
  stroke = 10,
  label,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={styles.chart} style={{ width: size, height: size }}>
      <svg className={styles.svg} width={size} height={size} role="img" aria-label={label} style={{ transform: 'rotate(-90deg)' }}>
        <circle className={styles.ringTrack} cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className={styles.ringFill}
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
        />
      </svg>
      {children ? (
        <div className={styles.ringCenter} aria-hidden>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** Horizontal meter, e.g. booked / capacity. */
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={styles.meter} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <div className={styles.meterFill} style={{ width: `${pct}%` }} />
    </div>
  );
}
