import styles from './charts.module.css';

type Day = { date: string; count: number } | null;

/**
 * GitHub-style visit calendar: one column per week (Mon at top), 13 weeks.
 * Visited days are filled in `--color-graphic`; empty days stay outlined,
 * and a visible legend + summary label carry the meaning, not colour alone.
 */
export function CalendarHeatmap({
  weeks,
  label,
  formatDay,
}: {
  weeks: { weekLabel: string; days: Day[] }[];
  label: string;
  formatDay: (iso: string) => string;
}) {
  const rows = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];
  return (
    <div>
      <div role="img" aria-label={label} className={styles.calendar} style={{ gridTemplateColumns: `auto repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {rows.map((r, d) => (
          <div key={d} style={{ display: 'contents' }}>
            <span className={styles.heatRowLabel}>{r}</span>
            {weeks.map((w) => {
              const day = w.days[d];
              if (!day) return <span key={w.weekLabel} className={styles.calOff} />;
              return (
                <span
                  key={w.weekLabel}
                  className={day.count > 0 ? styles.calOn : styles.calEmpty}
                  title={`${formatDay(day.date)}: ${day.count ? 'visited' : 'no visit'}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.legend} aria-hidden>
        <span className={styles.calEmpty} style={{ width: 12, height: 12 }} /> No visit
        <span className={styles.calOn} style={{ width: 12, height: 12, marginLeft: 8 }} /> Visited
      </div>
    </div>
  );
}
