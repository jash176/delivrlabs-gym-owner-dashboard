import { PackagePlus, PackageX, Pencil, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';

import { PageHeader, PageStack, StatRow } from '@/components/layout/page-header';
import { StockDrawer, type StockAction } from '@/components/store/stock-drawers';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';
import { Table } from '@/components/ui/table';
import { useProduct } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import { StockPill } from './store-products';

const KIND = { restock: { label: 'Restock', tone: 'success' }, sale: { label: 'Sale', tone: 'info' }, adjust: { label: 'Adjustment', tone: 'warning' } } as const;

export function ProductDetailPage() {
  const { id = '' } = useParams();
  const q = useProduct(id);
  const fmt = useFormat();
  const [action, setAction] = useState<StockAction>(null);
  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this product" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading product…
        </span>
        <Skeleton height={120} radius="var(--radius-lg)" />
        <Skeleton height={320} radius="var(--radius-lg)" />
      </PageStack>
    );
  if (!q.data)
    return (
      <Card>
        <EmptyState icon={PackageX} title="Product not found" action={<ButtonLink to="/store/products">All products</ButtonLink>} />
      </Card>
    );
  const { product: p, moves } = q.data;
  return (
    <PageStack className="fadeIn">
      <PageHeader
        back={{ to: '/store/products', label: 'Products' }}
        actions={
          <>
            <Button variant="primary" icon={PackagePlus} onClick={() => setAction({ kind: 'restock', product: p })}>
              Restock
            </Button>
            <Button icon={SlidersHorizontal} onClick={() => setAction({ kind: 'adjust', product: p })}>
              Adjust
            </Button>
            <ButtonLink to={`/store/products/${p.id}/edit`} variant="ghost" icon={Pencil}>
              Edit
            </ButtonLink>
          </>
        }
      />
      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <h2 className="title1">{p.name}</h2>
          <StockPill p={p} />
        </div>
        <p className="bodySm muted">
          {p.category} · {p.unit} · sells at {fmt.money(p.price)}
          {p.cost !== null ? ` · costs ${fmt.money(p.cost)}` : ''} · warn at {p.lowAt} left
        </p>
      </Card>
      <StatRow label="Product summary">
        <Card>
          <Stat label="In stock" value={Math.max(0, p.stock)} format={fmt.number} size="display3" meta={p.state === 'in' ? 'Healthy' : p.state === 'low' ? 'Running low' : 'Restock now'} />
        </Card>
        <Card>
          <Stat label="Sold, 30 days" value={p.sold30} format={fmt.number} size="display3" meta={fmt.money(p.revenue30)} />
        </Card>
        <Card>
          <Stat label="Margin" value={p.margin ?? 0} format={(n) => (p.margin === null ? '—' : `${n}%`)} size="display3" meta={p.cost !== null ? `${fmt.money(p.price - p.cost)} per unit` : 'Add a cost to see it'} />
        </Card>
      </StatRow>
      <Card aria-labelledby="moves-title">
        <CardHeader id="moves-title" title="Stock history" subtitle="Every change, newest first. Stock is always the sum of these." />
        <Table
          caption={`Stock history for ${p.name}`}
          compact
          stickyHeader={false}
          rows={moves}
          rowKey={(m) => m.id}
          columns={[
            { key: 'on', header: 'Date', cell: (m) => fmt.date(m.on) },
            { key: 'kind', header: 'Type', cell: (m) => <Pill tone={KIND[m.kind].tone}>{KIND[m.kind].label}</Pill> },
            { key: 'detail', header: 'Detail', hideBelow: 'sm', cell: (m) => <span className="bodySm muted">{m.supplier ?? m.reason ?? (m.saleId ? 'Store sale' : '')}</span> },
            { key: 'qty', header: 'Change', align: 'right', cell: (m) => <span className="tabular" style={{ fontWeight: 650 }}>{m.qty > 0 ? `+${m.qty}` : m.qty}</span> },
            { key: 'balance', header: 'Stock after', align: 'right', cell: (m) => m.balance },
          ]}
        />
      </Card>
      <StockDrawer action={action} onClose={() => setAction(null)} />
    </PageStack>
  );
}
