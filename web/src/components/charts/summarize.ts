import type { SeriesPoint } from '@/hooks/use-data';

/** "Collections, last 6 months, highest ₹2,27,750 in Sep" — the accessible name of a chart. */
export function summarizeSeries(title: string, period: string, points: SeriesPoint[], format: (n: number) => string): string {
  if (points.length === 0) return `${title}, ${period}, no data`;
  const max = points.reduce((a, b) => (b.value > a.value ? b : a));
  const min = points.reduce((a, b) => (b.value < a.value ? b : a));
  const last = points[points.length - 1];
  return `${title}, ${period}, highest ${format(max.value)} in ${max.label}, lowest ${format(min.value)} in ${min.label}, latest ${format(last.value)} (${last.label})`;
}
