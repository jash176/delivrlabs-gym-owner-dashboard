import { AlertTriangle, Plus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

import { pickOn } from '@shared/theme/build-theme';

import { gymAddress } from '@/app/resolve-gym';
import { DataTable, TableSkeleton } from '@/components/layout/data-table';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { toISODate } from '@shared/lib/format';

import { useGymList, type GymListRow } from './platform-api';
import styles from './platform.module.css';

const daysUntil = (iso: string | null) => (iso ? Math.round((new Date(`${iso}T00:00:00`).getTime() - new Date(`${toISODate(new Date())}T00:00:00`).getTime()) / 86_400_000) : null);

/** Subscription ends within 30 days (or already ended). */
export const renewalDue = (g: Pick<GymListRow, 'subscriptionEndsOn'>) => {
  const d = daysUntil(g.subscriptionEndsOn);
  return d !== null && d <= 30;
};

const date = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function Swatch({ color, monogram }: { color: string; monogram: string }) {
  return (
    <span className={styles.swatch} style={{ background: color, color: pickOn(color).on } as CSSProperties} aria-hidden>
      {monogram}
    </span>
  );
}

/** Every gym on the platform, with what needs attention (suspended, renewal due). */
export function GymsPage() {
  const q = useGymList();
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load gyms" error={q.error} onRetry={() => void q.refetch()} />
      </Card>
    );
  const rows = q.data;
  return (
    <PageStack className="fadeIn">
      <PageHeader
        title="Gyms"
        description={rows ? `${rows.length} gym${rows.length === 1 ? '' : 's'} · ${rows.filter((g) => g.status === 'active').length} active · ₹5,000 per gym per year` : 'Loading…'}
        actions={
          <ButtonLink to="/gyms/new" variant="primary" icon={Plus}>
            New gym
          </ButtonLink>
        }
      />
      {!rows ? (
        <TableSkeleton />
      ) : (
        <DataTable<GymListRow>
          caption="Gyms"
          noun="gyms"
          rows={rows}
          rowKey={(g) => g.id}
          rowHref={(g) => `/gyms/${g.id}`}
          searchLabel="Search gyms, owners, addresses"
          searchText={(g) => `${g.name} ${g.slug} ${g.ownerName ?? ''} ${g.ownerEmail ?? ''}`}
          filters={[
            { value: 'all', label: 'All', test: () => true },
            { value: 'active', label: 'Active', test: (g) => g.status === 'active' },
            { value: 'suspended', label: 'Suspended', test: (g) => g.status === 'suspended' },
            { value: 'renewal', label: 'Renewal due', test: renewalDue },
          ]}
          sorters={{
            name: (a, b) => a.name.localeCompare(b.name),
            members: (a, b) => a.activeMembers - b.activeMembers,
            ends: (a, b) => (a.subscriptionEndsOn ?? '9999').localeCompare(b.subscriptionEndsOn ?? '9999'),
          }}
          defaultSort={{ key: 'name', dir: 'asc' }}
          columns={[
            {
              key: 'name',
              header: 'Gym',
              sortable: true,
              cell: (g) => (
                <span className={styles.gymCell}>
                  <Swatch color={g.primaryColor} monogram={g.monogram} />
                  <Link to={`/gyms/${g.id}`} className={styles.gymName}>
                    {g.name}
                  </Link>
                </span>
              ),
            },
            { key: 'address', header: 'Web address', hideBelow: 'sm', cell: (g) => <span className={styles.address}>{gymAddress(g.slug)}</span> },
            { key: 'plan', header: 'Plan', cell: (g) => <Pill tone={g.plan === 'PRO' ? 'brand' : 'neutral'}>{g.plan === 'PRO' ? 'Pro' : 'Starter'}</Pill> },
            {
              key: 'status',
              header: 'Status',
              cell: (g) => (g.status === 'active' ? <Pill tone="success" dot>Active</Pill> : <Pill tone="danger" dot>Suspended</Pill>),
            },
            { key: 'members', header: 'Members', sortable: true, align: 'right', cell: (g) => `${g.activeMembers} / ${g.memberCount}` },
            {
              key: 'owner',
              header: 'Owner',
              hideBelow: 'md',
              cell: (g) => (g.ownerName || g.ownerEmail ? <span title={g.ownerEmail ?? ''}>{g.ownerName || g.ownerEmail}</span> : <span className="muted">No owner yet</span>),
            },
            {
              key: 'ends',
              header: 'Subscription ends',
              sortable: true,
              cell: (g) => (
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  {date(g.subscriptionEndsOn)}
                  {renewalDue(g) ? (
                    <Pill tone="warning" icon={AlertTriangle}>
                      {(daysUntil(g.subscriptionEndsOn) ?? 0) < 0 ? 'Ended' : 'Renew soon'}
                    </Pill>
                  ) : null}
                </span>
              ),
            },
          ]}
        />
      )}
    </PageStack>
  );
}
