import { BellRing, Check, CircleAlert, IndianRupee, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { percentChange } from '@shared/lib/finance';
import { plural } from '@shared/lib/format';

import { BarChart } from '@/components/charts/bar-chart';
import { summarizeSeries } from '@/components/charts/summarize';
import { TakePaymentDrawer } from '@/components/payments/take-payment-drawer';
import { DataTable, TableSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { ViewTabs } from '@/components/ui/tabs';
import { useFeature } from '@/features/use-feature';
import { useFees, useLogReminder, useReceipts, type DueItem, type FeesOverview, type PaymentMode, type Receipt as ReceiptRow } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { termLabel } from '@/lib/labels';
import { MemberCell } from '@/routes/members';
import cell from '@/routes/table-cells.module.css';

import styles from './fees.module.css';

type Tab = 'dues' | 'receipts';

export function FeesPage() {
  const q = useFees();
  const [params, setParams] = useSearchParams();
  // "payments" was the old tab name; it now lives under Receipts.
  const tab: Tab = params.get('tab') === 'receipts' || params.get('tab') === 'payments' ? 'receipts' : 'dues';
  // `action=record` is the old link from earlier builds; both open Take payment.
  const paying = params.get('action') === 'pay' || params.get('action') === 'record';
  const memberId = params.get('member') ?? undefined;
  const forMode = (params.get('for') as PaymentMode | null) ?? undefined;

  const setPaying = (on: boolean, id?: string, mode?: PaymentMode) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (on) next.set('action', 'pay');
        else next.delete('action');
        if (on && id) next.set('member', id);
        else next.delete('member');
        if (on && mode) next.set('for', mode);
        else next.delete('for');
        return next;
      },
      { replace: true },
    );

  return (
    <PageStack className="fadeIn">
      <PageHeader
        description="Cash collected, who still owes, and every payment."
        actions={
          <Button variant="primary" icon={IndianRupee} onClick={() => setPaying(true)}>
            Take payment
          </Button>
        }
      />
      {q.status === 'error' ? (
        <Card>
          <ErrorState title="Couldn’t load fees" error={q.error} onRetry={q.retry} />
        </Card>
      ) : !q.data ? (
        <FeesSkeleton />
      ) : (
        <FeesView d={q.data} tab={tab} onPay={(id) => setPaying(true, id, 'balance')} />
      )}
      <TakePaymentDrawer open={paying} memberId={memberId} mode={forMode} onClose={() => setPaying(false)} />
    </PageStack>
  );
}

function FeesView({ d, tab, onPay }: { d: FeesOverview; tab: Tab; onPay: (memberId: string) => void }) {
  const fmt = useFormat();
  const change = percentChange(d.collectedThisMonth, d.collectedLastMonthToDate);
  const methodTotal = Math.max(1, d.methodSplit.reduce((s, m) => s + m.amount, 0));

  return (
    <>
      <StatRow label="Fees summary">
        <Card>
          <Stat
            label="Collected this month"
            icon={Wallet}
            value={d.collectedThisMonth}
            format={fmt.money}
            size="display3"
            meta={
              change === null ? undefined : (
                <span className={change >= 0 ? styles.up : styles.down}>
                  {change >= 0 ? '▲' : '▼'} {Math.abs(change)}% vs same day last month
                </span>
              )
            }
          />
        </Card>
        <Card>
          <Stat
            label="Pending dues"
            icon={CircleAlert}
            value={d.pendingAmount}
            format={fmt.money}
            size="display3"
            meta={`${plural(d.duesCount, 'member')} · ${d.overdueCount} with expired terms`}
          />
        </Card>
        <Card>
          <Stat label="Payments this month" icon={Receipt} value={d.paymentsThisMonth} format={fmt.number} size="display3" meta="Recorded since the 1st" />
        </Card>
        <Card aria-labelledby="split-title">
          <h3 className="label muted" id="split-title">
            How members paid this month
          </h3>
          <ul className={styles.split}>
            {d.methodSplit.map((m) => (
              <li key={m.method} className={styles.splitRow}>
                <span className={styles.splitLabel}>{m.method}</span>
                <span className={styles.splitBar} aria-hidden>
                  <span style={{ width: `${(m.amount / methodTotal) * 100}%` }} />
                </span>
                <span className={styles.splitValue}>{fmt.moneyShort(m.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </StatRow>

      <Card aria-labelledby="coll-title">
        <CardHeader id="coll-title" title="Collections" subtitle="Cash collected per calendar month, last 12 months" />
        <BarChart data={d.trend} formatValue={fmt.moneyShort} label={summarizeSeries('Collections', 'last 12 months', d.trend, fmt.money)} height={200} />
      </Card>

      <section className={styles.tables} aria-label="Fees tables">
        <ViewTabs<Tab>
          label="Fees views"
          value={tab}
          options={[
            { value: 'dues', label: 'Dues', count: d.duesCount },
            { value: 'receipts', label: 'Receipts' },
          ]}
        />
        {tab === 'dues' ? <DuesTable rows={d.dues} onPay={onPay} /> : <ReceiptsTable today={d.today} />}
      </section>
    </>
  );
}

const DUE_FILTERS: TableFilter<DueItem>[] = [
  // `dues` is the default so the dashboard's /fees?filter=dues lands here with the same count.
  { value: 'dues', label: 'All dues', test: () => true },
  { value: 'overdue', label: 'Term expired', test: (m) => m.kind === 'overdue' },
  { value: 'partial', label: 'Part paid', test: (m) => m.kind === 'partial' },
];

function DuesTable({ rows, onPay }: { rows: DueItem[]; onPay: (id: string) => void }) {
  const fmt = useFormat();
  const reminders = useFeature('owner_reminders');
  const [sent, setSent] = useState<Set<string>>(() => new Set());
  const log = useLogReminder();
  const columns: Column<DueItem>[] = [
    { key: 'name', header: 'Member', sortable: true, cell: (m) => <MemberCell m={m} /> },
    {
      key: 'kind',
      header: 'Why',
      cell: (m) =>
        m.kind === 'overdue' ? (
          <Pill tone="danger" dot>
            Term expired
          </Pill>
        ) : (
          <Pill tone="warning" dot>
            Part paid
          </Pill>
        ),
    },
    { key: 'plan', header: 'Plan', sortable: true, hideBelow: 'sm', cell: (m) => m.planName },
    {
      key: 'ends',
      header: 'Term',
      sortable: true,
      hideBelow: 'md',
      cell: (m) => <span className={cell.sub}>{termLabel(m.daysLeft)}</span>,
    },
    { key: 'due', header: 'Due', sortable: true, align: 'right', cell: (m) => <span className={cell.due}>{fmt.money(m.amountDue)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (m) => (
        <span className={styles.rowActions}>
          {reminders.enabled ? (
            <Button
              size="sm"
              variant="ghost"
              icon={sent.has(m.id) ? Check : BellRing}
              disabled={sent.has(m.id)}
              aria-label={sent.has(m.id) ? `Reminder sent to ${m.firstName}` : `Remind ${m.firstName}`}
              onClick={() => {
                setSent((s) => new Set(s).add(m.id));
                log.mutate({ memberId: m.id, kind: 'due' });
              }}>
              {sent.has(m.id) ? 'Sent' : 'Remind'}
            </Button>
          ) : null}
          <Button size="sm" aria-label={`Take payment from ${m.firstName}`} onClick={() => onPay(m.id)}>
            Take payment
          </Button>
        </span>
      ),
    },
  ];
  return (
    <DataTable
      caption="Members with dues"
      noun="dues"
      rows={rows}
      columns={columns}
      rowKey={(m) => m.id}
      rowHref={(m) => `/members/${m.id}`}
      filters={DUE_FILTERS}
      defaultFilter="dues"
      searchText={(m) => `${m.name} ${m.phone.replace(/\D/g, '')}`}
      searchLabel="Search name or phone"
      sorters={{
        name: (a, b) => a.name.localeCompare(b.name),
        plan: (a, b) => a.planMonths - b.planMonths,
        ends: (a, b) => a.endOn.localeCompare(b.endOn),
        due: (a, b) => a.amountDue - b.amountDue,
      }}
      defaultSort={{ key: 'due', dir: 'desc' }}
    />
  );
}

const PURPOSE_LABEL = { new: 'New member', renew: 'Renewal', balance: 'Balance', sale: 'Store' } as const;

/** Every payment has a receipt, so the receipts list is the payment history. */
function ReceiptsTable({ today }: { today: string }) {
  const fmt = useFormat();
  const q = useReceipts();
  if (q.status === 'error') return <ErrorState title="Couldn’t load receipts" error={q.error} onRetry={q.retry} />;
  if (!q.data) return <TableSkeleton />;
  const month = today.slice(0, 7);
  const filters: TableFilter<ReceiptRow>[] = [
    { value: 'all', label: 'All', test: () => true },
    { value: 'month', label: 'This month', test: (r) => r.issuedOn.startsWith(month) },
    { value: 'membership', label: 'Membership', test: (r) => r.kind === 'membership' && !r.voided },
    { value: 'store', label: 'Store', test: (r) => r.kind === 'store' && !r.voided },
    { value: 'void', label: 'Void', test: (r) => r.voided },
  ];
  const columns: Column<ReceiptRow>[] = [
    {
      key: 'number',
      header: 'Receipt',
      sortable: true,
      cell: (r) => (
        <span className={cell.stack}>
          <Link to={`/receipts/${r.id}`} className={rowLinkClass}>
            {r.number}
          </Link>
          <span className={cell.sub}>
            {fmt.date(r.issuedOn)}
            {r.issuedAt ? `, ${r.issuedAt}` : ''}
          </span>
        </span>
      ),
    },
    {
      key: 'member',
      header: 'Received from',
      sortable: true,
      cell: (r) =>
        r.memberId ? (
          <Link to={`/members/${r.memberId}`} className={rowLinkClass}>
            {r.customerName}
          </Link>
        ) : (
          r.customerName
        ),
    },
    { key: 'purpose', header: 'For', hideBelow: 'sm', cell: (r) => (r.voided ? <Pill tone="danger">Void</Pill> : <Pill>{PURPOSE_LABEL[r.purpose]}</Pill>) },
    { key: 'method', header: 'Method', hideBelow: 'md', cell: (r) => r.method },
    {
      key: 'amount',
      header: 'Paid',
      sortable: true,
      align: 'right',
      cell: (r) => <span className={cell.money} style={r.voided ? { textDecoration: 'line-through', opacity: 0.6 } : undefined}>{fmt.money(r.paid)}</span>,
    },
  ];
  return (
    <DataTable
      caption="Receipts"
      noun="receipts"
      rows={q.data.rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowHref={(r) => `/receipts/${r.id}`}
      filters={filters}
      searchText={(r) => `${r.number} ${r.customerName} ${r.customerPhone.replace(/\D/g, '')}`}
      searchLabel="Search receipt no. or name"
      sorters={{
        number: (a, b) => a.issuedOn.localeCompare(b.issuedOn) || a.number.localeCompare(b.number),
        member: (a, b) => a.customerName.localeCompare(b.customerName),
        amount: (a, b) => a.paid - b.paid,
      }}
      defaultSort={{ key: 'number', dir: 'desc' }}
    />
  );
}

function FeesSkeleton() {
  return (
    <>
      <StatRow>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={132} radius="var(--radius-lg)" />
        ))}
      </StatRow>
      <Skeleton height={280} radius="var(--radius-lg)" />
      <TableSkeleton />
    </>
  );
}
