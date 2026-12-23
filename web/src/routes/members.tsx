import { UserPlus } from 'lucide-react';
import { Link } from 'react-router';

import { DataTable, TableSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Avatar } from '@/components/ui/avatar';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/pill';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { useFeature } from '@/features/use-feature';
import { useMemberTable, type MemberListItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { STATUS_ORDER, termLabel, visitLabel } from '@/lib/labels';
import cell from '@/routes/table-cells.module.css';

const FILTERS: TableFilter<MemberListItem>[] = [
  { value: 'all', label: 'All', test: () => true },
  // "Active" = term not ended (includes expiring), the same rule as the dashboard.
  { value: 'active', label: 'Active', test: (m) => m.daysLeft >= 0 },
  { value: 'expiring', label: 'Expiring', test: (m) => m.status === 'expiring' },
  { value: 'overdue', label: 'Overdue', test: (m) => m.status === 'overdue' },
  { value: 'lapsed', label: 'Lapsed', test: (m) => m.status === 'lapsed' },
];

const SORTERS: Record<string, (a: MemberListItem, b: MemberListItem) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  plan: (a, b) => a.planMonths - b.planMonths || a.name.localeCompare(b.name),
  status: (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.daysLeft - b.daysLeft,
  ends: (a, b) => a.endOn.localeCompare(b.endOn),
  due: (a, b) => a.amountDue - b.amountDue,
  visit: (a, b) => (a.daysSinceVisit ?? 9999) - (b.daysSinceVisit ?? 9999),
  joined: (a, b) => a.joinedOn.localeCompare(b.joinedOn),
};

/** Name cell shared by the member-based tables: avatar, linked name, phone. */
export function MemberCell({ m, to }: { m: { id: string; name: string; phone: string }; to?: string }) {
  return (
    <span className={cell.member}>
      <Avatar name={m.name} />
      <span className={cell.stack}>
        <Link to={to ?? `/members/${m.id}`} className={rowLinkClass}>
          {m.name}
        </Link>
        <span className={cell.sub}>{m.phone}</span>
      </span>
    </span>
  );
}

export function MembersPage() {
  const q = useMemberTable();
  const fmt = useFormat();
  const attendance = useFeature('owner_attendance');

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load members" error={q.error} onRetry={q.retry} />
      </Card>
    );

  const columns: Column<MemberListItem>[] = [
    { key: 'name', header: 'Member', sortable: true, cell: (m) => <MemberCell m={m} /> },
    { key: 'plan', header: 'Plan', sortable: true, cell: (m) => m.planName, hideBelow: 'sm' },
    { key: 'status', header: 'Status', sortable: true, cell: (m) => <StatusPill status={m.status} /> },
    {
      key: 'ends',
      header: 'Term ends',
      sortable: true,
      cell: (m) => (
        <span className={cell.stack}>
          <span>{fmt.date(m.endOn)}</span>
          <span className={cell.sub}>{termLabel(m.daysLeft)}</span>
        </span>
      ),
    },
    {
      key: 'due',
      header: 'Due',
      sortable: true,
      align: 'right',
      cell: (m) => (m.amountDue > 0 ? <span className={cell.due}>{fmt.money(m.amountDue)}</span> : <span className={cell.sub}>—</span>),
    },
    ...(attendance.enabled
      ? [{ key: 'visit', header: 'Last visit', sortable: true, hideBelow: 'md' as const, cell: (m: MemberListItem) => visitLabel(m.daysSinceVisit) }]
      : []),
    { key: 'joined', header: 'Joined', sortable: true, hideBelow: 'md', cell: (m) => fmt.date(m.joinedOn) },
  ];

  const all = q.data ?? [];
  const active = all.filter((m) => m.daysLeft >= 0).length;

  return (
    <PageStack className="fadeIn">
      <PageHeader
        description={q.data ? `${fmt.number(all.length)} members on your books · ${fmt.number(active)} active` : 'Loading members…'}
        actions={
          <ButtonLink to="/members/new" variant="primary" icon={UserPlus}>
            Add member
          </ButtonLink>
        }
      />
      {q.data ? (
        <DataTable
          caption="Members"
          noun="members"
          rows={all}
          columns={columns}
          rowKey={(m) => m.id}
          rowHref={(m) => `/members/${m.id}`}
          filters={FILTERS}
          searchText={(m) => `${m.name} ${m.phone} ${m.phone.replace(/\D/g, '')}`}
          searchLabel="Search name or phone"
          sorters={SORTERS}
          defaultSort={{ key: 'name', dir: 'asc' }}
        />
      ) : (
        <TableSkeleton />
      )}
    </PageStack>
  );
}
