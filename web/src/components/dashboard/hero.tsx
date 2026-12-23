import { ArrowRight, CalendarClock, ScanLine, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Link } from 'react-router';

import { percentChange } from '@shared/lib/finance';
import { plural } from '@shared/lib/format';

import { Sparkline } from '@/components/charts/line-chart';
import { summarizeSeries } from '@/components/charts/summarize';
import { CardLink } from '@/components/ui/card';
import { CountUp } from '@/components/ui/count-up';
import { Stat } from '@/components/ui/stat';
import { useFeature } from '@/features/use-feature';
import type { AdminDashboard } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from './dashboard.module.css';

/** Brand-filled hero: cash collected this month, trend and what's still pending. */
export function CollectedCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const change = percentChange(d.collectedThisMonth, d.collectedLastMonthToDate);
  const up = change !== null && change >= 0;
  const trendLabel = summarizeSeries('Collections', 'last 6 months', d.collectionTrend, fmt.money);

  return (
    <section className={styles.hero} aria-labelledby="collected-title">
      <div className={styles.heroBody}>
        <div className={styles.heroMain}>
          <h2 className={styles.heroEyebrow} id="collected-title">
            Collected this month
          </h2>
          <p className={`display1 ${styles.heroValue}`}>
            <CountUp value={d.collectedThisMonth} format={fmt.money} />
          </p>
          <p className={styles.heroCompare}>
            {change !== null ? (
              <span className={styles.delta}>
                <span aria-hidden>{up ? '▲' : '▼'}</span>
                <span className="srOnly">{up ? 'Up' : 'Down'}</span>
                {Math.abs(change)}%
              </span>
            ) : null}
            <span>
              vs <strong className="tabular">{fmt.money(d.collectedLastMonthToDate)}</strong> by this day last month
            </span>
          </p>
        </div>
        <div className={styles.heroSpark}>
          <Sparkline data={d.collectionTrend} label={trendLabel} height={64} onBrand />
          <p className={styles.sparkCaption} aria-hidden>
            {d.collectionTrend[0]?.label}–{d.collectionTrend[d.collectionTrend.length - 1]?.label}
          </p>
        </div>
      </div>
      <div className={styles.heroFoot}>
        <span>
          <strong className="tabular">{fmt.money(d.pendingAmount)}</strong> pending from {plural(d.attention.overdue.count, 'member')}
        </span>
        <Link to="/fees?filter=dues" className={styles.heroLink}>
          View dues <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function Delta({ diff, suffix }: { diff: number; suffix: string }) {
  if (diff === 0) return <span className={styles.statMeta}>Same as {suffix}</span>;
  const up = diff > 0;
  return (
    <span className={`${styles.statMeta} ${up ? styles.up : styles.down}`}>
      {up ? <TrendingUp size={14} aria-hidden /> : <TrendingDown size={14} aria-hidden />}
      {up ? '+' : '−'}
      {Math.abs(diff)} vs {suffix}
    </span>
  );
}

export function ActiveMembersCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const renewals = useFeature('owner_renewals');
  return (
    <CardLink to="/members?filter=active" aria-label={`Active members: ${d.activeMembers}, ${d.joinedThisMonth} joined this month. Open members.`}>
      <Stat
        label="Active members"
        icon={Users}
        value={d.activeMembers}
        format={fmt.number}
        meta={
          <span className={`${styles.statMeta} ${d.joinedThisMonth > 0 ? styles.up : ''}`}>
            +{d.joinedThisMonth} joined this month
          </span>
        }
        footer={
          renewals.enabled ? (
            <span className={`bodySm muted ${styles.statMeta}`} style={{ fontWeight: 500 }}>
              <CalendarClock size={14} aria-hidden /> {plural(d.attention.renewalsThisWeek.count, 'renewal')} due in 7 days
            </span>
          ) : undefined
        }
      />
    </CardLink>
  );
}

export function CheckInsCard({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const diff = d.todaysCheckIns - d.typicalCheckIns;
  return (
    <CardLink
      to="/attendance"
      aria-label={`Check-ins today: ${d.todaysCheckIns}. A typical day has ${d.typicalCheckIns} by this hour. Open attendance.`}>
      <Stat
        label="Check-ins today"
        icon={ScanLine}
        value={d.todaysCheckIns}
        format={fmt.number}
        meta={<Delta diff={diff} suffix={`typical (${d.typicalCheckIns}) by now`} />}
        footer={<Sparkline data={d.weekCheckIns} label={summarizeSeries('Check-ins', 'last 7 days', d.weekCheckIns, fmt.number)} height={40} />}
      />
    </CardLink>
  );
}
