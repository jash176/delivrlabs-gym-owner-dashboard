import { CalendarCheck, Flame, Clock, Timer, UserRound, UserX } from 'lucide-react';
import { useParams } from 'react-router';

import { BarChart } from '@/components/charts/bar-chart';
import { CalendarHeatmap } from '@/components/charts/calendar-heatmap';
import { summarizeSeries } from '@/components/charts/summarize';
import { AdaptiveGrid } from '@/components/layout/adaptive-grid';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill, StatusPill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { useMemberAttendance, type MemberAttendance } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { hourLabel, visitLabel } from '@/lib/labels';
import { engagement } from '@/routes/attendance';

import styles from './member-detail.module.css';

export function MemberAttendancePage() {
  const { memberId = '' } = useParams();
  const q = useMemberAttendance(memberId);

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load attendance" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading attendance…
        </span>
        <Skeleton width={110} height={14} />
        <Skeleton height={96} radius="var(--radius-lg)" />
        <StatRow>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={120} radius="var(--radius-lg)" />
          ))}
        </StatRow>
        <Skeleton height={260} radius="var(--radius-lg)" />
      </PageStack>
    );
  if (!q.data)
    return (
      <Card>
        <EmptyState icon={UserX} title="Member not found" action={<ButtonLink to="/attendance">Back to attendance</ButtonLink>} />
      </Card>
    );
  return <View a={q.data} />;
}

function View({ a }: { a: MemberAttendance }) {
  const fmt = useFormat();
  const m = a.member;
  const e = engagement(m);
  const visitedDays = a.calendar.flatMap((w) => w.days).filter((d) => d && d.count > 0).length;

  return (
    <PageStack className="fadeIn">
      <PageHeader back={{ to: '/attendance', label: 'Attendance' }} />
      <Card>
        <div className={styles.identity}>
          <div className={styles.who}>
            <Avatar name={m.name} size="lg" />
            <div className={styles.whoText}>
              <div className={styles.nameRow}>
                <h2 className="title1">{m.name}</h2>
                <StatusPill status={m.status} />
                <Pill tone={e.tone} dot>
                  {e.label}
                </Pill>
              </div>
              <p className="bodySm muted">
                {m.planName} · last visit {visitLabel(m.daysSinceVisit).toLowerCase()}
              </p>
            </div>
          </div>
          <ButtonLink to={`/members/${m.id}`} icon={UserRound}>
            View profile
          </ButtonLink>
        </div>
      </Card>

      <StatRow label="Attendance summary">
        <Card>
          <Stat label="Visits, 90 days" icon={CalendarCheck} value={a.visits90} format={fmt.number} size="display3" meta={`${m.visits30} in the last 30 days`} />
        </Card>
        <Card>
          <Stat label="Per week" icon={Timer} value={Math.round(m.avgPerWeek * 10)} format={(n) => (n / 10).toFixed(1)} size="display3" meta="Average over the last 4 weeks" />
        </Card>
        <Card>
          <Stat
            label="Weekly streak"
            icon={Flame}
            value={a.streakWeeks}
            format={(n) => `${n} wk`}
            size="display3"
            meta={a.longestGapDays ? `Longest gap ${a.longestGapDays} days` : 'No gaps yet'}
          />
        </Card>
        <Card>
          <Stat label="Usually comes at" icon={Clock} value={m.usualHour ?? 0} format={() => hourLabel(m.usualHour)} size="display3" meta="Most frequent check-in hour" />
        </Card>
      </StatRow>

      <AdaptiveGrid
        items={[
          {
            key: 'calendar',
            span: 'wide',
            render: () => (
              <Card aria-labelledby="cal-title">
                <CardHeader id="cal-title" title="Visit calendar" subtitle="Last 13 weeks" />
                <CalendarHeatmap
                  weeks={a.calendar}
                  formatDay={(iso) => fmt.date(iso)}
                  label={`Visit calendar, last 90 days: visited on ${visitedDays} days, last visit ${visitLabel(m.daysSinceVisit).toLowerCase()}.`}
                />
              </Card>
            ),
          },
          {
            key: 'hours',
            span: 'half',
            render: () => (
              <Card aria-labelledby="hours-title">
                <CardHeader id="hours-title" title="Check-in times" subtitle="All visits in the last 90 days" />
                <BarChart
                  data={a.byHour}
                  highlight={a.byHour.findIndex((h) => Number(h.key) === m.usualHour)}
                  formatValue={(n) => (n ? String(n) : '')}
                  label={summarizeSeries('Check-ins by hour', 'last 90 days', a.byHour, fmt.number)}
                  height={200}
                />
              </Card>
            ),
          },
          {
            key: 'weekly',
            span: 'full',
            render: () => (
              <Card aria-labelledby="weekly-title">
                <CardHeader id="weekly-title" title="Visits per week" subtitle="Weeks start on Monday" />
                <BarChart data={a.weekly} formatValue={String} label={summarizeSeries('Visits per week', 'last 13 weeks', a.weekly, fmt.number)} height={180} />
              </Card>
            ),
          },
        ]}
      />
    </PageStack>
  );
}
