import { CalendarCheck, ScanLine, TrendingUp, UserCheck, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';

import { parseISODate, toISODate } from '@shared/lib/format';

import { Heatmap } from '@/components/charts/heatmap';
import { LineChart } from '@/components/charts/line-chart';
import { summarizeSeries } from '@/components/charts/summarize';
import { CheckInDrawer } from '@/components/attendance/check-in-drawer';
import { AdaptiveGrid } from '@/components/layout/adaptive-grid';
import { DataTable, TableSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { useAttendance, type AttendanceOverview, type MemberListItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { hourLabel, visitLabel } from '@/lib/labels';
import cell from '@/routes/table-cells.module.css';

/** Engagement buckets for the attendance table; shown as text pills, never colour alone. */
export function engagement(m: MemberListItem): { label: string; tone: 'success' | 'warning' | 'neutral' } {
  if (m.daysSinceVisit === null || m.daysSinceVisit >= 10) return { label: 'Slipping', tone: 'warning' };
  if (m.avgPerWeek >= 3) return { label: 'Regular', tone: 'success' };
  return { label: 'Occasional', tone: 'neutral' };
}

export function AttendancePage() {
  const q = useAttendance();
  const [params, setParams] = useSearchParams();
  const checkingIn = params.get('action') === 'checkin';
  const setCheckingIn = (on: boolean) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (on) next.set('action', 'checkin');
        else next.delete('action');
        return next;
      },
      { replace: true },
    );
  return (
    <PageStack className="fadeIn">
      <PageHeader
        description="Who’s showing up, when the floor is busiest, and who’s drifting away."
        actions={
          <Button variant="primary" icon={UserCheck} onClick={() => setCheckingIn(true)}>
            Check in a member
          </Button>
        }
      />
      <CheckInDrawer open={checkingIn} onClose={() => setCheckingIn(false)} />
      {q.status === 'error' ? (
        <Card>
          <ErrorState title="Couldn’t load attendance" error={q.error} onRetry={q.retry} />
        </Card>
      ) : !q.data ? (
        <>
          <StatRow>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={132} radius="var(--radius-lg)" />
            ))}
          </StatRow>
          <Skeleton height={300} radius="var(--radius-lg)" />
          <TableSkeleton />
        </>
      ) : (
        <AttendanceView d={q.data} />
      )}
    </PageStack>
  );
}

function Delta({ diff, what }: { diff: number; what: string }) {
  if (diff === 0) return <span>Same as {what}</span>;
  return (
    <span className={diff > 0 ? cell.up : cell.down}>
      {diff > 0 ? '▲' : '▼'} {Math.abs(diff)} vs {what}
    </span>
  );
}

function AttendanceView({ d }: { d: AttendanceOverview }) {
  const fmt = useFormat();
  const engagedPct = d.activeCount ? Math.round((d.engaged / d.activeCount) * 100) : 0;
  const t = parseISODate(d.today);
  const newSince = toISODate(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 30));

  const filters: TableFilter<MemberListItem>[] = [
    // Same population as the dashboard's "Active members".
    { value: 'all', label: 'All active', test: () => true },
    { value: 'regular', label: 'Regulars', test: (m) => engagement(m).label === 'Regular' },
    { value: 'slipping', label: 'Slipping', test: (m) => engagement(m).label === 'Slipping' },
    { value: 'new', label: 'New this month', test: (m) => m.joinedOn >= newSince },
  ];

  const columns: Column<MemberListItem>[] = [
    {
      key: 'name',
      header: 'Member',
      sortable: true,
      cell: (m) => (
        <span className={cell.member}>
          <Avatar name={m.name} />
          <span className={cell.stack}>
            <Link to={`/attendance/${m.id}`} className={rowLinkClass}>
              {m.name}
            </Link>
            <span className={cell.sub}>{m.planName}</span>
          </span>
        </span>
      ),
    },
    { key: 'visits', header: 'Visits (30d)', sortable: true, align: 'right', cell: (m) => <span className={cell.money}>{m.visits30}</span> },
    { key: 'week', header: 'Per week', sortable: true, align: 'right', hideBelow: 'sm', cell: (m) => m.avgPerWeek.toFixed(1) },
    { key: 'last', header: 'Last visit', sortable: true, cell: (m) => visitLabel(m.daysSinceVisit) },
    { key: 'hour', header: 'Usually at', hideBelow: 'md', cell: (m) => hourLabel(m.usualHour) },
    {
      key: 'engagement',
      header: 'Pattern',
      cell: (m) => {
        const e = engagement(m);
        return (
          <Pill tone={e.tone} dot>
            {e.label}
          </Pill>
        );
      },
    },
  ];

  return (
    <>
      <StatRow label="Attendance summary">
        <Card>
          <Stat label="Check-ins today" icon={ScanLine} value={d.todayCount} format={fmt.number} size="display3" meta={<Delta diff={d.todayCount - d.typicalByNow} what={`typical (${d.typicalByNow}) by now`} />} />
        </Card>
        <Card>
          <Stat label="Last 7 days" icon={CalendarCheck} value={d.thisWeek} format={fmt.number} size="display3" meta={<Delta diff={d.thisWeek - d.lastWeek} what="the 7 days before" />} />
        </Card>
        <Card>
          <Stat label="Daily average" icon={TrendingUp} value={d.avgPerDay} format={fmt.number} size="display3" meta="Over the last 30 days" />
        </Card>
        <Card>
          <Stat
            label="Engaged members"
            icon={Users}
            value={engagedPct}
            format={(n) => `${n}%`}
            size="display3"
            meta={`${d.engaged} of ${d.activeCount} active members came in this week`}
          />
        </Card>
      </StatRow>

      <AdaptiveGrid
        items={[
          {
            key: 'daily',
            span: 'wide',
            render: () => (
              <Card aria-labelledby="daily-title">
                <CardHeader id="daily-title" title="Daily check-ins" subtitle="Last 30 days" />
                <LineChart data={d.daily} formatValue={(n) => String(Math.round(n))} label={summarizeSeries('Daily check-ins', 'last 30 days', d.daily, fmt.number)} height={220} />
              </Card>
            ),
          },
          {
            key: 'pattern',
            span: 'half',
            render: () => (
              <Card aria-labelledby="pattern-title">
                <CardHeader id="pattern-title" title="Busiest times" subtitle="Average check-ins by weekday and hour, last 4 weeks" />
                <Heatmap hours={d.pattern.hours} days={d.pattern.days} title="Average check-ins by weekday and hour, last 4 weeks" />
              </Card>
            ),
          },
        ]}
      />

      <section aria-labelledby="att-members-title" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
        <h2 className="title2" id="att-members-title">
          Members
        </h2>
        <DataTable
          caption="Member attendance"
          noun="members"
          rows={d.members}
          columns={columns}
          rowKey={(m) => m.id}
          rowHref={(m) => `/attendance/${m.id}`}
          filters={filters}
          searchText={(m) => `${m.name} ${m.phone.replace(/\D/g, '')}`}
          searchLabel="Search member"
          sorters={{
            name: (a, b) => a.name.localeCompare(b.name),
            visits: (a, b) => a.visits30 - b.visits30,
            week: (a, b) => a.avgPerWeek - b.avgPerWeek,
            last: (a, b) => (a.daysSinceVisit ?? 9999) - (b.daysSinceVisit ?? 9999),
          }}
          defaultSort={{ key: 'visits', dir: 'desc' }}
        />
      </section>
    </>
  );
}
