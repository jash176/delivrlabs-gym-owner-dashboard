import type { SeriesPoint } from '@/hooks/use-data';
import { useElementWidth } from '@/hooks/use-element-width';

import styles from './charts.module.css';

function path(points: [number, number][]) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

/** Sparkline: line + soft area, no axes. Set `onBrand` when drawn on a primary fill. */
export function Sparkline({
  data,
  label,
  height = 48,
  onBrand,
}: {
  data: SeriesPoint[];
  label: string;
  height?: number;
  onBrand?: boolean;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const values = data.map((d) => d.value);
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const pad = 4;
  const pts: [number, number][] = data.map((d, i) => [
    pad + (i / Math.max(1, data.length - 1)) * (width - pad * 2),
    pad + (1 - (d.value - min) / (max - min || 1)) * (height - pad * 2),
  ]);
  const last = pts[pts.length - 1];

  return (
    <div ref={ref} className={[styles.chart, onBrand && styles.onBrand].filter(Boolean).join(' ')} style={{ height }}>
      {width > 0 && pts.length > 1 ? (
        <svg className={styles.svg} width={width} height={height} role="img" aria-label={label}>
          <path className={styles.area} d={`${path(pts)} L${last[0]},${height} L${pts[0][0]},${height} Z`} />
          <path className={styles.line} d={path(pts)} />
          <circle className={styles.dot} cx={last[0]} cy={last[1]} r={3.5} />
        </svg>
      ) : null}
    </div>
  );
}

/** Line / area chart with x labels and three horizontal gridlines. */
export function LineChart({
  data,
  label,
  height = 200,
  formatValue,
  area = true,
}: {
  data: SeriesPoint[];
  label: string;
  height?: number;
  formatValue: (n: number) => string;
  area?: boolean;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const left = 52;
  const right = 8;
  const top = 10;
  const bottom = 24;
  const plotW = Math.max(0, width - left - right);
  const plotH = height - top - bottom;
  const max = Math.max(1, ...data.map((d) => d.value)) * 1.1;
  const pts: [number, number][] = data.map((d, i) => [
    left + (i / Math.max(1, data.length - 1)) * plotW,
    top + (1 - d.value / max) * plotH,
  ]);
  const ticks = [0, 0.5, 1].map((t) => ({ y: top + (1 - t) * plotH, v: max * t }));
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 48)));

  return (
    <div ref={ref} className={styles.chart} style={{ height }}>
      {width > 0 && pts.length > 1 ? (
        <svg className={styles.svg} width={width} height={height} role="img" aria-label={label}>
          {ticks.map((t) => (
            <g key={t.y}>
              <line className={styles.grid} x1={left} x2={width - right} y1={t.y} y2={t.y} />
              <text className={styles.axisLabel} x={left - 8} y={t.y + 4} textAnchor="end">
                {formatValue(t.v)}
              </text>
            </g>
          ))}
          {area ? (
            <path className={styles.area} d={`${path(pts)} L${pts[pts.length - 1][0]},${top + plotH} L${pts[0][0]},${top + plotH} Z`} />
          ) : null}
          <path className={styles.line} d={path(pts)} />
          {data.map((d, i) =>
            i % labelEvery === 0 || i === data.length - 1 ? (
              <text key={d.key} className={styles.axisLabel} x={pts[i][0]} y={height - 6} textAnchor="middle">
                {d.label}
              </text>
            ) : null,
          )}
          <circle className={styles.dot} cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={4} />
        </svg>
      ) : null}
    </div>
  );
}
