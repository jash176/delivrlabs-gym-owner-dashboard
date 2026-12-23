import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SegmentedControl, SelectField, TextField } from '@/components/ui/inputs';
import { useAdjustStock, useRestock, type ProductItem } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from '@/components/payments/take-payment.module.css';

export type StockAction = { kind: 'restock' | 'adjust'; product: ProductItem } | null;

/** Restock (stock in from a supplier) or adjust (damaged, expired, count correction). */
export function StockDrawer({ action, onClose }: { action: StockAction; onClose: () => void }) {
  return (
    <Drawer open={action !== null} onClose={onClose} title={action?.kind === 'adjust' ? 'Adjust stock' : 'Restock'}>
      {action ? (action.kind === 'restock' ? <RestockForm key={action.product.id} p={action.product} onClose={onClose} /> : <AdjustForm key={action.product.id} p={action.product} onClose={onClose} />) : null}
    </Drawer>
  );
}

function Header({ p }: { p: ProductItem }) {
  return (
    <div className={styles.member}>
      <div>
        <p className="label">{p.name}</p>
        <p className="labelSm muted" style={{ fontWeight: 500 }}>
          {p.unit}
        </p>
      </div>
      <span className="label tabular">{p.stock} in stock</span>
    </div>
  );
}

function RestockForm({ p, onClose }: { p: ProductItem; onClose: () => void }) {
  const fmt = useFormat();
  const restock = useRestock();
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState(p.cost === null ? '' : String(p.cost));
  const [supplier, setSupplier] = useState('');
  const n = Number(qty);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!(n > 0) || restock.isPending) return;
    restock.mutate({ productId: p.id, qty: n, unitCost: cost ? Number(cost) : null, supplier }, { onSuccess: onClose });
  };
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Header p={p} />
      <div className={styles.row}>
        <TextField label="Quantity received" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} autoFocus />
        <TextField label="Cost per unit (₹)" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ''))} hint="Optional, for margins" />
      </div>
      <TextField label="Supplier (optional)" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
      {n > 0 ? (
        <p className={styles.preview} role="status">
          Stock goes from {p.stock} to {p.stock + n}
          {cost ? ` · ${fmt.money(n * Number(cost))} spent` : ''}
        </p>
      ) : null}
      {restock.isError ? <p role="alert" className={styles.err}>{restock.error instanceof Error ? restock.error.message : 'Couldn’t save.'}</p> : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!(n > 0) || restock.isPending}>
          Add stock
        </Button>
      </div>
    </form>
  );
}

const REASONS = ['Stock count correction', 'Damaged', 'Expired', 'Used in the gym', 'Returned to supplier'];

function AdjustForm({ p, onClose }: { p: ProductItem; onClose: () => void }) {
  const adjust = useAdjustStock();
  const [dir, setDir] = useState<'out' | 'in'>('out');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const n = Number(qty) * (dir === 'out' ? -1 : 1);
  const error = dir === 'out' && Number(qty) > p.stock ? `Only ${p.stock} in stock` : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!n || error || adjust.isPending) return;
    adjust.mutate({ productId: p.id, qty: n, reason }, { onSuccess: onClose });
  };
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Header p={p} />
      <div className={styles.field}>
        <span className="label">Change</span>
        <SegmentedControl<'out' | 'in'>
          label="Direction"
          block
          options={[
            { value: 'out', label: 'Remove stock' },
            { value: 'in', label: 'Add stock' },
          ]}
          value={dir}
          onChange={setDir}
        />
      </div>
      <div className={styles.row}>
        <TextField label="Quantity" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} error={error} />
        <SelectField label="Reason" value={reason} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
      </div>
      {n && !error ? (
        <p className={styles.preview} role="status">
          Stock goes from {p.stock} to {p.stock + n}
        </p>
      ) : null}
      {adjust.isError ? <p role="alert" className={styles.err}>{adjust.error instanceof Error ? adjust.error.message : 'Couldn’t save.'}</p> : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!n || !!error || adjust.isPending}>
          Save adjustment
        </Button>
      </div>
    </form>
  );
}
