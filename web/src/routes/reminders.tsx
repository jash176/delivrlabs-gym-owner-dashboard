import { BellRing, Cake, Check, CircleAlert, History, Send } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { plural } from '@shared/lib/format';

import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill, type Tone } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { ViewTabs } from '@/components/ui/tabs';
import { useLogReminder, useReminders, type QueueItem, type ReminderKind, type ReminderLogItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import cell from '@/routes/table-cells.module.css';

import styles from './fees.module.css';

type Tab = 'queue' | 'history';

const KIND: Record<ReminderKind, { label: string; tone: Tone }> = {
  due: { label: 'Payment due', tone: 'danger' },
  renewal: { label: 'Renewal', tone: 'warning' },
  birthday: { label: 'Birthday', tone: 'brand' },
};

export function RemindersPage() {
  const q = useReminders();
  const [params] = useSearchParams();
  const tab: Tab = params.get('tab') === 'history' ? 'history' : 'queue';
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const log = useLogReminder();
  const fmt = useFormat();

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load reminders" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (!q.data) return <TableTabsSkeleton stats />;

  const { queue, history } = q.data;
  const pending = queue.filter((i) => !sent.has(i.id));
  const send = (id: string) => {
    setSent((s) => new Set(s).add(id));
    const item = queue.find((i) => i.id === id);
    if (item) log.mutate({ memberId: item.memberId, kind: item.kind });
  };

  return (
    <PageStack className="fadeIn">
      <PageHeader description="Nudge members on WhatsApp or SMS about dues, renewals and birthdays." />
      <StatRow label="Reminders summary">
        <Card>
          <Stat label="Ready to send" icon={Send} value={pending.length} format={fmt.number} size="display3" meta={`${plural(pending.filter((i) => i.kind === 'due').length, 'due')} · ${plural(pending.filter((i) => i.kind === 'renewal').length, 'renewal')}`} />
        </Card>
        <Card>
          <Stat label="Sent, last 14 days" icon={History} value={history.length + sent.size} format={fmt.number} size="display3" meta={`${history.filter((h) => h.channel === 'WhatsApp').length} on WhatsApp`} />
        </Card>
        <Card>
          <Stat label="Money waiting on reminders" icon={CircleAlert} value={pending.filter((i) => i.kind === 'due').reduce((s, i) => s + i.amount, 0)} format={fmt.money} size="display3" meta="Dues in the queue" />
        </Card>
      </StatRow>
      <section className={styles.tables} aria-label="Reminders tables">
        <ViewTabs<Tab>
          label="Reminder views"
          value={tab}
          options={[
            { value: 'queue', label: 'Ready to send', count: pending.length },
            { value: 'history', label: 'Sent', count: history.length },
          ]}
        />
        {tab === 'queue' ? <QueueTable rows={queue} sent={sent} onSend={send} /> : <HistoryTable rows={history} />}
      </section>
    </PageStack>
  );
}

function QueueTable({ rows, sent, onSend }: { rows: QueueItem[]; sent: Set<string>; onSend: (id: string) => void }) {
  const fmt = useFormat();
  const filters: TableFilter<QueueItem>[] = [
    { value: 'all', label: 'All', test: () => true },
    { value: 'due', label: 'Dues', test: (i) => i.kind === 'due' },
    { value: 'renewal', label: 'Renewals', test: (i) => i.kind === 'renewal' },
    { value: 'birthday', label: 'Birthdays', test: (i) => i.kind === 'birthday' },
  ];
  const columns: Column<QueueItem>[] = [
    {
      key: 'name',
      header: 'Member',
      sortable: true,
      cell: (i) => (
        <span className={cell.stack}>
          <Link to={`/members/${i.memberId}`} className={rowLinkClass}>
            {i.name}
          </Link>
          <span className={cell.sub}>{i.phone}</span>
        </span>
      ),
    },
    {
      key: 'kind',
      header: 'Reason',
      cell: (i) => (
        <Pill tone={KIND[i.kind].tone} icon={i.kind === 'birthday' ? Cake : undefined} dot={i.kind !== 'birthday'}>
          {KIND[i.kind].label}
        </Pill>
      ),
    },
    {
      key: 'detail',
      header: 'Message',
      hideBelow: 'sm',
      cell: (i) => (
        <span className={cell.sub} style={{ whiteSpace: 'normal' }}>
          {i.kind === 'due'
            ? `“Hi ${i.name.split(' ')[0]}, ${fmt.money(i.amount)} is pending on your membership.”`
            : i.kind === 'renewal'
              ? `“Your membership ${i.daysLeft === 0 ? 'ends today' : `ends in ${i.daysLeft} day${i.daysLeft === 1 ? '' : 's'}`}. Reply to renew.”`
              : `“Happy birthday ${i.name.split(' ')[0]}!”`}
        </span>
      ),
    },
    { key: 'priority', header: 'Urgency', sortable: true, hideBelow: 'md', cell: (i) => (i.priority >= 2 ? <Pill tone="danger" dot>High</Pill> : i.priority >= 1 ? <Pill tone="warning" dot>Medium</Pill> : <Pill dot>Normal</Pill>) },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (i) => (
        <Button
          size="sm"
          variant={sent.has(i.id) ? 'ghost' : 'secondary'}
          icon={sent.has(i.id) ? Check : BellRing}
          disabled={sent.has(i.id)}
          aria-label={sent.has(i.id) ? `Reminder sent to ${i.name}` : `Send ${KIND[i.kind].label.toLowerCase()} reminder to ${i.name}`}
          onClick={() => onSend(i.id)}>
          {sent.has(i.id) ? 'Sent' : 'Send'}
        </Button>
      ),
    },
  ];
  return (
    <DataTable
      caption="Reminders ready to send"
      noun="reminders"
      rows={rows}
      columns={columns}
      rowKey={(i) => i.id}
      rowHref={(i) => `/members/${i.memberId}`}
      filters={filters}
      searchText={(i) => i.name}
      searchLabel="Search member"
      sorters={{ name: (a, b) => a.name.localeCompare(b.name), priority: (a, b) => a.priority - b.priority }}
      defaultSort={{ key: 'priority', dir: 'desc' }}
    />
  );
}

function HistoryTable({ rows }: { rows: ReminderLogItem[] }) {
  const fmt = useFormat();
  const filters: TableFilter<ReminderLogItem>[] = [
    { value: 'all', label: 'All', test: () => true },
    { value: 'due', label: 'Dues', test: (r) => r.kind === 'due' },
    { value: 'renewal', label: 'Renewals', test: (r) => r.kind === 'renewal' },
    { value: 'birthday', label: 'Birthdays', test: (r) => r.kind === 'birthday' },
  ];
  const columns: Column<ReminderLogItem>[] = [
    { key: 'date', header: 'Sent', sortable: true, cell: (r) => <span className={cell.nowrap}>{fmt.date(r.sentOn)}</span> },
    {
      key: 'name',
      header: 'Member',
      sortable: true,
      cell: (r) => (
        <Link to={`/members/${r.memberId}`} className={rowLinkClass}>
          {r.memberName}
        </Link>
      ),
    },
    { key: 'kind', header: 'Reason', cell: (r) => <Pill tone={KIND[r.kind].tone}>{KIND[r.kind].label}</Pill> },
    { key: 'channel', header: 'Channel', cell: (r) => r.channel },
  ];
  return (
    <DataTable
      caption="Sent reminders"
      noun="sent reminders"
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowHref={(r) => `/members/${r.memberId}`}
      filters={filters}
      searchText={(r) => r.memberName}
      searchLabel="Search member"
      sorters={{ date: (a, b) => a.sentOn.localeCompare(b.sentOn), name: (a, b) => a.memberName.localeCompare(b.memberName) }}
      defaultSort={{ key: 'date', dir: 'desc' }}
    />
  );
}
