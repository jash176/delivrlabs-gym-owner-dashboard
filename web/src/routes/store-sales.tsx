import { Link } from 'react-router';

import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { StoreTabs } from '@/components/store/store-tabs';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { useSales, type Sale } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import cell from '@/routes/table-cells.module.css';

export function StoreSalesPage() {
  const q = useSales();
  const fmt = useFormat();
  const header = (
    <>
      <PageHeader description="Every store sale, with its receipt." />
      <StoreTabs />
    </>
  );
  if (q.status === 'error')
    return (
      <PageStack>
        {header}
        <Card>
          <ErrorState title="Couldn’t load sales" error={q.error} onRetry={q.retry} />
        </Card>
      </PageStack>
    );
  if (!q.data)
    return (
      <PageStack>
        {header}
        <TableTabsSkeleton />
      </PageStack>
    );
  const { today, rows } = q.data;
  const month = today.slice(0, 7);
  const filters: TableFilter<Sale>[] = [
    { value: 'all', label: 'All', test: () => true },
    { value: 'today', label: 'Today', test: (s) => s.on === today },
    { value: 'month', label: 'This month', test: (s) => s.on.startsWith(month) },
    { value: 'members', label: 'Members', test: (s) => !!s.memberId },
    { value: 'account', label: 'On balance', test: (s) => s.onAccount },
  ];
  const columns: Column<Sale>[] = [
    {
      key: 'on',
      header: 'Date',
      sortable: true,
      cell: (s) => (
        <span className={cell.stack}>
          <Link to={`/receipts/${s.receiptId}`} className={rowLinkClass}>
            {fmt.date(s.on)}
          </Link>
          <span className={cell.sub}>{s.at ?? ''}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      cell: (s) => <span className="bodySm">{s.lines.map((l) => `${l.name} × ${l.qty}`).join(', ')}</span>,
    },
    {
      key: 'customer',
      header: 'Customer',
      sortable: true,
      hideBelow: 'sm',
      cell: (s) =>
        s.memberId ? (
          <Link to={`/members/${s.memberId}`} className={rowLinkClass}>
            {s.customerName}
          </Link>
        ) : (
          <span className={cell.sub}>{s.customerName}</span>
        ),
    },
    { key: 'method', header: 'Paid by', hideBelow: 'md', cell: (s) => (s.onAccount ? <Pill tone="warning">On balance</Pill> : s.method) },
    { key: 'total', header: 'Total', sortable: true, align: 'right', cell: (s) => <span className={cell.money}>{fmt.money(s.total)}</span> },
  ];
  return (
    <PageStack className="fadeIn">
      {header}
      <DataTable
        caption="Store sales"
        noun="sales"
        rows={rows}
        columns={columns}
        rowKey={(s) => s.id}
        rowHref={(s) => `/receipts/${s.receiptId}`}
        filters={filters}
        searchText={(s) => `${s.customerName} ${s.lines.map((l) => l.name).join(' ')}`}
        searchLabel="Search customer or product"
        sorters={{ on: (a, b) => a.on.localeCompare(b.on) || (a.at ?? '').localeCompare(b.at ?? ''), customer: (a, b) => a.customerName.localeCompare(b.customerName), total: (a, b) => a.total - b.total }}
        defaultSort={{ key: 'on', dir: 'desc' }}
      />
    </PageStack>
  );
}
