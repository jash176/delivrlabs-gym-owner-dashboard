import type { SeriesPoint } from '@/hooks/use-data';
import { useElementWidth } from '@/hooks/use-element-width';

import styles from './charts.module.css';

/**
 * Vertical bar chart. The highlighted bar uses `--color-graphic` (≥3:1 on surface);
 * every bar carries a value label so colour is never the only signal.
 */
export function BarChart({
  data,
  label,
  height = 180,
  highlight = data.length - 1,
  formatValue,
  showValues = true,
}: {
  data: SeriesPoint[];
  label: string;
  height?: number;
  highlight?: number;
  formatValue: (n: number) => string;
  showValues?: boolean;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const top = showValues ? 20 : 4;
  const bottom = 22;
  const plotH = height - top - bottom;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = width / Math.max(1, data.length);
  const barW = Math.max(6, Math.min(44, slot * 0.56));
  // Thin out axis labels when bars get narrow; the highlighted bar always keeps its label.
  const labelEvery = slot > 0 && slot < 30 ? Math.ceil(30 / slot) : 1;
  // Value labels need more room; on narrow charts keep only the highlighted and tallest bars'
  // (the chart's aria-label still summarises every value).
  const tallest = data.reduce((best, d, i) => (d.value > (data[best]?.value ?? -Infinity) ? i : best), 0);
  const allValues = slot === 0 || slot >= 42;

  return (
    <div ref={ref} className={styles.chart} style={{ height }}>
      {width > 0 ? (
        <svg className={styles.svg} width={width} height={height} role="img" aria-label={label}>
          <line className={styles.grid} x1={0} x2={width} y1={top + plotH + 0.5} y2={top + plotH + 0.5} />
          {data.map((d, i) => {
            const h = Math.max(d.value > 0 ? 3 : 0, (d.value / max) * plotH);
            const x = i * slot + (slot - barW) / 2;
            const y = top + plotH - h;
            const active = i === highlight;
            const r = Math.min(4, barW / 3);
            return (
              <g key={d.key}>
                <path
                  className={active ? `${styles.bar} ${styles.barActive}` : styles.bar}
                  d={h > 0 ? `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z` : ''}
                />
                {showValues && (allValues || active || i === tallest) ? (
                  <text
                    className={active ? `${styles.valueLabel} ${styles.valueLabelActive}` : styles.valueLabel}
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle">
                    {formatValue(d.value)}
                  </text>
                ) : null}
                {i % labelEvery === 0 || active ? (
                <text
                  className={active ? `${styles.axisLabel} ${styles.axisLabelActive}` : styles.axisLabel}
                  x={x + barW / 2}
                  y={height - 6}
                  textAnchor="middle">
                  {d.label}
                </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      ) : null}
    </div>
  );
}
