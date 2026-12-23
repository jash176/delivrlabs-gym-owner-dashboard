import type { HeatmapDay } from '@/hooks/use-data';

import styles from './charts.module.css';

const hourLabel = (h: number) => (h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`);

/** Hour-of-day × day heatmap. Opacity encodes volume; the label summarises the peak. */
export function Heatmap({ hours, days, title = 'Check-ins by hour, last 7 days' }: { hours: number[]; days: HeatmapDay[]; title?: string }) {
  const max = Math.max(1, ...days.flatMap((d) => d.counts));
  let peak = { day: '', hour: 0, count: -1 };
  for (const d of days) d.counts.forEach((c, i) => c > peak.count && (peak = { day: d.label, hour: hours[i], count: c }));
  const label = `${title}. Busiest: ${peak.day} at ${hourLabel(peak.hour)} with ${peak.count} check-ins.`;

  return (
    <div>
      <div
        role="img"
        aria-label={label}
        className={styles.heatmap}
        style={{ gridTemplateColumns: `auto repeat(${hours.length}, minmax(0, 1fr))` }}>
        {days.map((d) => (
          <div key={d.key} style={{ display: 'contents' }}>
            <span className={styles.heatRowLabel}>{d.label}</span>
            {d.counts.map((c, i) => (
              <span
                key={hours[i]}
                className={c === 0 ? `${styles.heatCell} ${styles.heatEmpty}` : styles.heatCell}
                style={c === 0 ? undefined : { opacity: 0.18 + 0.82 * (c / max) }}
                title={`${d.label} ${hourLabel(hours[i])}: ${c}`}
              />
            ))}
          </div>
        ))}
        <span />
        {hours.map((h, i) => (
          <span key={h} className={styles.heatColLabel}>
            {i % 3 === 0 ? hourLabel(h) : ''}
          </span>
        ))}
      </div>
      <div className={styles.legend} aria-hidden>
        Fewer
        <span className={styles.legendSwatch} style={{ opacity: 0.2 }} />
        <span className={styles.legendSwatch} style={{ opacity: 0.55 }} />
        <span className={styles.legendSwatch} />
        More
      </div>
    </div>
  );
}
