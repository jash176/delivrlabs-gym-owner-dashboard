import { greeting } from '@shared/lib/format';

import { useGym } from '@/app/config-context';
import { AttentionRow } from '@/components/dashboard/attention-row';
import { AttendanceCard, BirthdaysCard, InquiriesCard, NextEventCard, RenewalsCard, RevenueCard } from '@/components/dashboard/cards';
import styles from '@/components/dashboard/dashboard.module.css';
import { ActiveMembersCard, CheckInsCard, CollectedCard } from '@/components/dashboard/hero';
import { QuickActions } from '@/components/dashboard/quick-actions';
import { AdaptiveGrid, type GridItem } from '@/components/layout/adaptive-grid';
import { TopBarHeading } from '@/components/layout/app-shell';
import { Card } from '@/components/ui/card';
import { DASHBOARD_SHOWS } from '@/features/dashboard-config';
import { ErrorState } from '@/components/ui/empty-state';
import { ProLockSummary } from '@/components/ui/pro-lock';
import { Skeleton } from '@/components/ui/skeleton';
import { useLockedOwnerFeatures } from '@/features/use-feature';
import { useDashboard, useOwnerProfile, type AdminDashboard } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { useWide } from '@/hooks/use-media-query';

/** Top-bar heading for "/": greeting, today's date and the gym name. */
export function DashboardHeading() {
  const owner = useOwnerProfile();
  const gym = useGym();
  const fmt = useFormat();
  return <TopBarHeading title={`${greeting()}, ${owner.firstName}`} subtitle={`${fmt.date(new Date(), 'weekday')} · ${gym.name}`} />;
}

export function Dashboard() {
  const q = useDashboard();
  if (q.status === 'error') {
    return (
      <Card>
        <ErrorState title="Couldn’t load your dashboard" error={q.error} onRetry={q.retry} />
      </Card>
    );
  }
  if (!q.data) return <DashboardSkeleton />;
  return <DashboardView d={q.data} />;
}

function DashboardView({ d }: { d: AdminDashboard }) {
  const wide = useWide();
  const locked = useLockedOwnerFeatures();

  const hero: GridItem[] = [
    { key: 'collected', feature: 'owner_fees', span: wide ? 'wide' : 'full', render: () => <CollectedCard d={d} /> },
    { key: 'active', span: 'half', render: () => <ActiveMembersCard d={d} /> },
    ...(DASHBOARD_SHOWS.attendance
      ? [{ key: 'checkins', feature: 'owner_attendance' as const, span: 'half' as const, render: () => <CheckInsCard d={d} /> }]
      : []),
  ];

  const grid: GridItem[] = [
    { key: 'revenue', feature: 'owner_revenue_analytics', span: 'wide', render: () => <RevenueCard d={d} /> },
    { key: 'renewals', feature: 'owner_renewals', span: 'half', render: () => <RenewalsCard d={d} /> },
    ...(DASHBOARD_SHOWS.attendance
      ? [{ key: 'attendance', feature: 'owner_attendance' as const, span: 'wide' as const, render: () => <AttendanceCard d={d} /> }]
      : []),
    { key: 'inquiries', feature: 'owner_inquiries', span: 'half', render: () => <InquiriesCard d={d} /> },
    { key: 'event', feature: 'owner_events', span: 'half', render: () => <NextEventCard d={d} /> },
    { key: 'birthdays', feature: 'owner_birthdays', span: 'half', render: () => <BirthdaysCard d={d} /> },
    ...(locked.length ? [{ key: 'pro', span: 'half' as const, render: () => <ProLockSummary features={locked} /> }] : []),
  ];

  return (
    <div className={`${styles.page} fadeIn`}>
      <AttentionRow d={d} />
      <AdaptiveGrid items={hero} columns={{ base: 2, wide: 4 }} />
      <QuickActions />
      <AdaptiveGrid items={grid} />
    </div>
  );
}

function SkeletonCard({ height }: { height: number }) {
  return (
    <Card style={{ minHeight: height }}>
      <div className={styles.skeletonStack}>
        <Skeleton width="40%" height={16} />
        <Skeleton width="25%" height={12} />
        <Skeleton height={height - 110} style={{ marginTop: 12 }} />
      </div>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className={styles.page} aria-busy="true" aria-label="Loading dashboard">
      <span className="srOnly" role="status">
        Loading dashboard…
      </span>
      <div className={styles.attention}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={76} radius="var(--radius-md)" />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 'var(--gutter)' }}>
        <Skeleton height={220} radius="var(--radius-lg)" />
        <SkeletonCard height={220} />
        <SkeletonCard height={220} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={64} radius="var(--radius-md)" />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--gutter)' }}>
        <SkeletonCard height={340} />
        <SkeletonCard height={340} />
      </div>
    </div>
  );
}
