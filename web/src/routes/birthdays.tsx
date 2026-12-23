import { Cake, MessageCircle, PartyPopper } from 'lucide-react';
import { Link } from 'react-router';

import { relativeDays } from '@shared/lib/format';

import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { ButtonAnchor } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { Avatar } from '@/components/ui/avatar';
import { useBirthdays, type BirthdayItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { cap } from '@/lib/labels';
import cell from '@/routes/table-cells.module.css';

const FILTERS: TableFilter<BirthdayItem>[] = [
  { value: 'today', label: 'Today', test: (b) => b.daysAway === 0 },
  // 7 days matches the dashboard's "Birthdays this week".
  { value: 'week', label: 'Next 7 days', test: (b) => b.daysAway <= 7 },
  { value: 'month', label: 'Next 30 days', test: () => true },
];

export function BirthdaysPage() {
  const q = useBirthdays();
  const fmt = useFormat();

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load birthdays" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (!q.data) return <TableTabsSkeleton stats={3} />;

  const rows = q.data.rows;
  const columns: Column<BirthdayItem>[] = [
    {
      key: 'name',
      header: 'Member',
      sortable: true,
      cell: (b) => (
        <span className={cell.member}>
          <Avatar name={b.name} />
          <span className={cell.stack}>
            <Link to={`/members/${b.id}`} className={rowLinkClass}>
              {b.name}
            </Link>
            <span className={cell.sub}>{b.planName}</span>
          </span>
        </span>
      ),
    },
    { key: 'when', header: 'Birthday', sortable: true, cell: (b) => <span className={cell.nowrap}>{fmt.date(b.nextOn, 'weekday')}</span> },
    {
      key: 'in',
      header: 'When',
      sortable: true,
      cell: (b) =>
        b.daysAway === 0 ? (
          <Pill tone="brand" icon={PartyPopper}>
            Today
          </Pill>
        ) : (
          <Pill>{cap(relativeDays(b.daysAway))}</Pill>
        ),
    },
    { key: 'turning', header: 'Turning', sortable: true, align: 'right', hideBelow: 'sm', cell: (b) => b.turning },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (b) => (
        <ButtonAnchor
          size="sm"
          icon={MessageCircle}
          href={`https://wa.me/${b.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Happy birthday ${b.firstName}! 🎉 Wishing you a great year ahead from all of us.`)}`}
          aria-label={`Send birthday wishes to ${b.firstName} on WhatsApp (opens in a new tab)`}>
          Send wishes
        </ButtonAnchor>
      ),
    },
  ];

  return (
    <PageStack className="fadeIn">
      <PageHeader description="Members celebrating soon. A quick message goes a long way." />
      <StatRow label="Birthdays summary">
        <Card>
          <Stat label="Today" icon={PartyPopper} value={rows.filter((b) => b.daysAway === 0).length} format={fmt.number} size="display3" meta={rows.filter((b) => b.daysAway === 0).map((b) => b.firstName).join(' & ') || 'No birthdays today'} />
        </Card>
        <Card>
          <Stat label="Next 7 days" icon={Cake} value={rows.filter((b) => b.daysAway <= 7).length} format={fmt.number} size="display3" meta="This week’s celebrations" />
        </Card>
        <Card>
          <Stat label="Next 30 days" icon={Cake} value={rows.length} format={fmt.number} size="display3" meta="Active and recently expired members" />
        </Card>
      </StatRow>
      <DataTable
        caption="Upcoming birthdays"
        noun="birthdays"
        rows={rows}
        columns={columns}
        rowKey={(b) => b.id}
        rowHref={(b) => `/members/${b.id}`}
        filters={FILTERS}
        defaultFilter="week"
        searchText={(b) => b.name}
        searchLabel="Search member"
        sorters={{
          name: (a, b) => a.name.localeCompare(b.name),
          when: (a, b) => a.daysAway - b.daysAway,
          in: (a, b) => a.daysAway - b.daysAway,
          turning: (a, b) => a.turning - b.turning,
        }}
        defaultSort={{ key: 'in', dir: 'asc' }}
      />
    </PageStack>
  );
}
