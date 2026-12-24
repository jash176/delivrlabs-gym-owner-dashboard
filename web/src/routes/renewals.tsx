import { BellRing, CalendarClock, Check, CircleAlert, IndianRupee, MessageCircle, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { plural } from '@shared/lib/format';

import { TakePaymentDrawer } from '@/components/payments/take-payment-drawer';
import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Button, ButtonAnchor } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { type Column } from '@/components/ui/table';
import { useFeature } from '@/features/use-feature';
import { useLogReminder, useRenewals, type MemberListItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { termLabel } from '@/lib/labels';
import { MemberCell } from '@/routes/members';
import cell from '@/routes/table-cells.module.css';

/** "7 days" is the default so the page count equals the dashboard's "Renewals in 7 days". */
const FILTERS: TableFilter<MemberListItem>[] = [
  { value: 'week', label: 'Next 7 days', test: (m) => m.daysLeft >= 0 && m.daysLeft <= 7 },
  { value: 'month', label: 'Next 30 days', test: (m) => m.daysLeft >= 0 },
  { value: 'ended', label: 'Recently ended', test: (m) => m.daysLeft < 0 },
];

const SORTERS: Record<string, (a: MemberListItem, b: MemberListItem) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  plan: (a, b) => a.planMonths - b.planMonths,
  ends: (a, b) => a.endOn.localeCompare(b.endOn),
  value: (a, b) => a.price - b.price,
  due: (a, b) => a.amountDue - b.amountDue,
};

export function RenewalsPage() {
  const q = useRenewals();
  const fmt = useFormat();
  const reminders = useFeature('owner_reminders');
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const log = useLogReminder();
  const [renewing, setRenewing] = useState<string | null>(null);

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load renewals" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (!q.data) return <TableTabsSkeleton stats />;

  const rows = q.data.rows;
  const week = rows.filter((m) => m.daysLeft >= 0 && m.daysLeft <= 7);
  const ended = rows.filter((m) => m.daysLeft < 0);
  const weekValue = week.reduce((s, m) => s + m.price, 0);

  const columns: Column<MemberListItem>[] = [
    { key: 'name', header: 'Member', sortable: true, cell: (m) => <MemberCell m={m} /> },
    { key: 'plan', header: 'Plan', sortable: true, hideBelow: 'sm', cell: (m) => m.planName },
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
      key: 'status',
      header: 'Urgency',
      cell: (m) =>
        m.daysLeft < 0 ? (
          <Pill tone="danger" dot>
            Ended
          </Pill>
        ) : m.daysLeft <= 2 ? (
          <Pill tone="warning" dot>
            {m.daysLeft === 0 ? 'Today' : m.daysLeft === 1 ? 'Tomorrow' : `${m.daysLeft} days`}
          </Pill>
        ) : (
          <Pill dot>{m.daysLeft} days</Pill>
        ),
    },
    { key: 'value', header: 'Renewal', sortable: true, align: 'right', hideBelow: 'md', cell: (m) => <span className={cell.money}>{fmt.money(m.price)}</span> },
    {
      key: 'due',
      header: 'Owes',
      sortable: true,
      align: 'right',
      cell: (m) => (m.amountDue > 0 ? <span className={cell.due}>{fmt.money(m.amountDue)}</span> : <span className={cell.sub}>—</span>),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (m) => {
        const done = sent.has(m.id);
        return (
          <span style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
            <Button size="sm" variant="primary" icon={RefreshCw} aria-label={`Renew ${m.firstName}`} onClick={() => setRenewing(m.id)}>
              Renew
            </Button>
            {reminders.enabled ? (
              <Button
                size="sm"
                variant="ghost"
                icon={done ? Check : BellRing}
                disabled={done}
                aria-label={done ? `Reminder sent to ${m.firstName}` : `Remind ${m.firstName}`}
                onClick={() => {
                  setSent((s) => new Set(s).add(m.id));
                  log.mutate({ memberId: m.id, kind: 'renewal' });
                }}>
                {done ? 'Sent' : 'Remind'}
              </Button>
            ) : null}
            <ButtonAnchor
              size="sm"
              icon={MessageCircle}
              href={`https://wa.me/${m.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hi ${m.firstName}, your membership ${termLabel(m.daysLeft)}. Reply to renew!`)}`}
              aria-label={`WhatsApp ${m.firstName} (opens in a new tab)`}>
              WhatsApp
            </ButtonAnchor>
          </span>
        );
      },
    },
  ];

  return (
    <PageStack className="fadeIn">
      <PageHeader description="Memberships ending soon, and terms that ended in the last 30 days." />
      <StatRow label="Renewals summary">
        <Card>
          <Stat label="Ending in 7 days" icon={CalendarClock} value={week.length} format={fmt.number} size="display3" meta={`${plural(week.filter((m) => m.daysLeft <= 1).length, 'member')} by tomorrow`} />
        </Card>
        <Card>
          <Stat label="Renewal value, 7 days" icon={IndianRupee} value={weekValue} format={fmt.money} size="display3" meta="If every member renews on the same plan" />
        </Card>
        <Card>
          <Stat label="Ended, last 30 days" icon={CircleAlert} value={ended.length} format={fmt.number} size="display3" meta="Not renewed yet" />
        </Card>
      </StatRow>
      <DataTable
        caption="Renewals"
        noun="renewals"
        rows={rows}
        columns={columns}
        rowKey={(m) => m.id}
        rowHref={(m) => `/members/${m.id}`}
        filters={FILTERS}
        defaultFilter="week"
        searchText={(m) => `${m.name} ${m.phone.replace(/\D/g, '')}`}
        searchLabel="Search name or phone"
        sorters={SORTERS}
        defaultSort={{ key: 'ends', dir: 'asc' }}
      />
      <TakePaymentDrawer open={renewing !== null} memberId={renewing ?? undefined} mode="renew" onClose={() => setRenewing(null)} />
    </PageStack>
  );
}
