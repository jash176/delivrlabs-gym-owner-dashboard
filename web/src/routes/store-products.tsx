import { PackagePlus, Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { DataTable, TableTabsSkeleton, type TableFilter } from '@/components/layout/data-table';
import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { StockDrawer, type StockAction } from '@/components/store/stock-drawers';
import { StoreTabs } from '@/components/store/store-tabs';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Stat } from '@/components/ui/stat';
import { rowLinkClass, type Column } from '@/components/ui/table';
import { useStoreOverview, type ProductItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import cell from '@/routes/table-cells.module.css';

export function StockPill({ p }: { p: Pick<ProductItem, 'state' | 'stock' | 'active'> }) {
  if (!p.active) return <Pill>Inactive</Pill>;
  if (p.state === 'out') return <Pill tone="danger" dot>Out of stock</Pill>;
  if (p.state === 'low') return <Pill tone="warning" dot>Low · {p.stock}</Pill>;
  return <Pill tone="success" dot>{p.stock} in stock</Pill>;
}

const FILTERS: TableFilter<ProductItem>[] = [
  { value: 'all', label: 'All', test: (p) => p.active },
  { value: 'low', label: 'Low or out', test: (p) => p.active && p.state !== 'in' },
  { value: 'out', label: 'Out of stock', test: (p) => p.active && p.state === 'out' },
  { value: 'inactive', label: 'Inactive', test: (p) => !p.active },
];

export function StoreProductsPage() {
  const q = useStoreOverview();
  const fmt = useFormat();
  const [action, setAction] = useState<StockAction>(null);

  const header = (
    <>
      <PageHeader
        description="What you stock, what’s running low, and how much you make on each."
        actions={
          <ButtonLink to="/store/products/new" variant="primary" icon={Plus}>
            Add product
          </ButtonLink>
        }
      />
      <StoreTabs />
    </>
  );
  if (q.status === 'error')
    return (
      <PageStack>
        {header}
        <Card>
          <ErrorState title="Couldn’t load products" error={q.error} onRetry={q.retry} />
        </Card>
      </PageStack>
    );
  if (!q.data)
    return (
      <PageStack>
        {header}
        <TableTabsSkeleton stats={4} />
      </PageStack>
    );
  const d = q.data;
  const stockValue = d.products.filter((p) => p.active && p.cost !== null).reduce((t, p) => t + Math.max(0, p.stock) * (p.cost ?? 0), 0);

  const columns: Column<ProductItem>[] = [
    {
      key: 'name',
      header: 'Product',
      sortable: true,
      cell: (p) => (
        <span className={cell.stack}>
          <Link to={`/store/products/${p.id}`} className={rowLinkClass}>
            {p.name}
          </Link>
          <span className={cell.sub}>
            {p.category} · {p.unit}
          </span>
        </span>
      ),
    },
    { key: 'price', header: 'Price', sortable: true, align: 'right', cell: (p) => <span className={cell.money}>{fmt.money(p.price)}</span> },
    { key: 'margin', header: 'Margin', sortable: true, align: 'right', hideBelow: 'md', cell: (p) => (p.margin === null ? <span className={cell.sub}>—</span> : `${p.margin}%`) },
    { key: 'stock', header: 'Stock', sortable: true, cell: (p) => <StockPill p={p} /> },
    { key: 'sold', header: 'Sold (30d)', sortable: true, align: 'right', hideBelow: 'sm', cell: (p) => p.sold30 },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (p) => (
        <span style={{ display: 'inline-flex', gap: 6 }}>
          <Button size="sm" icon={PackagePlus} aria-label={`Restock ${p.name}`} onClick={() => setAction({ kind: 'restock', product: p })}>
            Restock
          </Button>
          <Button size="sm" variant="ghost" icon={SlidersHorizontal} aria-label={`Adjust stock of ${p.name}`} onClick={() => setAction({ kind: 'adjust', product: p })}>
            Adjust
          </Button>
        </span>
      ),
    },
  ];

  return (
    <PageStack className="fadeIn">
      {header}
      <StatRow label="Store summary">
        <Card>
          <Stat label="Sales this month" value={d.salesThisMonth} format={fmt.money} size="display3" meta={`${d.salesCount} sales · kept apart from membership fees`} />
        </Card>
        <Card>
          <Stat label="Gross profit" value={Math.max(0, d.grossProfit)} format={fmt.money} size="display3" meta="This month, where cost is known" />
        </Card>
        <Card>
          <Stat label="Low or out of stock" value={d.lowStock} format={fmt.number} size="display3" meta="Active products" />
        </Card>
        <Card>
          <Stat label="Stock value" value={stockValue} format={fmt.money} size="display3" meta="At cost" />
        </Card>
      </StatRow>
      <DataTable
        caption="Products"
        noun="products"
        rows={d.products}
        columns={columns}
        rowKey={(p) => p.id}
        rowHref={(p) => `/store/products/${p.id}`}
        filters={FILTERS}
        searchText={(p) => `${p.name} ${p.category}`}
        searchLabel="Search products"
        sorters={{
          name: (a, b) => a.name.localeCompare(b.name),
          price: (a, b) => a.price - b.price,
          margin: (a, b) => (a.margin ?? -1) - (b.margin ?? -1),
          stock: (a, b) => a.stock - b.stock,
          sold: (a, b) => a.sold30 - b.sold30,
        }}
        defaultSort={{ key: 'name', dir: 'asc' }}
      />
      <StockDrawer action={action} onClose={() => setAction(null)} />
    </PageStack>
  );
}
