import { CircleCheck, FileText, MessageCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useGym } from '@/app/config-context';
import { MemberSelect } from '@/components/members/member-select';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { StoreTabs } from '@/components/store/store-tabs';
import { Button, ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Checkbox, FilterChips, SearchField, SegmentedControl, TextField } from '@/components/ui/inputs';
import { Pill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { PRODUCT_CATEGORIES, useCreateSale, useStoreOverview, type PayMethod, type ProductItem, type Receipt } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { receiptMessage, whatsappLink } from '@/lib/receipt-text';

import styles from './store.module.css';

export function StoreSellPage() {
  const q = useStoreOverview();
  return (
    <PageStack className="fadeIn">
      <PageHeader description="Sell supplements, snacks and merch. Every sale gets a receipt and comes off stock." />
      <StoreTabs />
      {q.status === 'error' ? (
        <Card>
          <ErrorState title="Couldn’t load the store" error={q.error} onRetry={q.retry} />
        </Card>
      ) : !q.data ? (
        <div className={styles.sell} aria-busy="true">
          <Skeleton height={420} radius="var(--radius-lg)" />
          <Skeleton height={420} radius="var(--radius-lg)" />
        </div>
      ) : (
        <Sell products={q.data.products.filter((p) => p.active)} />
      )}
    </PageStack>
  );
}

type Cart = Map<string, number>;

function Sell({ products }: { products: ProductItem[] }) {
  const fmt = useFormat();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [cart, setCart] = useState<Cart>(() => new Map());
  const [done, setDone] = useState<Receipt | null>(null);
  const byId = new Map(products.map((p) => [p.id, p]));

  const shown = products.filter((p) => (category === 'all' || p.category === category) && p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const next = new Map(c);
      if (qty <= 0) next.delete(id);
      else next.set(id, Math.min(qty, byId.get(id)?.stock ?? qty));
      return next;
    });

  if (done) return <SaleDone receipt={done} onNew={() => setDone(null)} />;

  return (
    <div className={styles.sell}>
      <section className={styles.catalog} aria-label="Products">
        <div className={styles.toolbar}>
          <FilterChips
            label="Category"
            options={[{ value: 'all', label: 'All' }, ...PRODUCT_CATEGORIES.filter((c) => products.some((p) => p.category === c)).map((c) => ({ value: c, label: c }))]}
            value={category}
            onChange={setCategory}
          />
          <SearchField label="Search products" placeholder="Search products" value={search} onChange={setSearch} />
        </div>
        {shown.length === 0 ? (
          <Card>
            <EmptyState compact icon={ShoppingBag} title="No products match" />
          </Card>
        ) : (
          <ul className={styles.grid}>
            {shown.map((p) => {
              const inCart = cart.get(p.id) ?? 0;
              const full = inCart >= p.stock;
              return (
                <li key={p.id} style={{ display: 'flex' }}>
                  <button
                    type="button"
                    className={[styles.tile, inCart && styles.inCart].filter(Boolean).join(' ')}
                    style={{ flex: 1 }}
                    disabled={p.state === 'out' || full}
                    onClick={() => setQty(p.id, inCart + 1)}
                    aria-label={`Add ${p.name}, ${fmt.money(p.price)}${p.state === 'out' ? ', out of stock' : `, ${p.stock} in stock`}${inCart ? `, ${inCart} in cart` : ''}`}>
                    <span className={styles.tileName}>{p.name}</span>
                    <span className="labelSm muted" style={{ fontWeight: 500 }}>
                      {p.unit}
                    </span>
                    {p.state === 'out' ? (
                      <Pill tone="danger">Out of stock</Pill>
                    ) : p.state === 'low' ? (
                      <Pill tone="warning">Only {p.stock} left</Pill>
                    ) : (
                      <Pill>{p.stock} in stock</Pill>
                    )}
                    <span className={styles.tilePrice}>
                      {fmt.money(p.price)}
                      {inCart ? <span className="labelSm" style={{ color: 'var(--color-brand-text)' }}> · {inCart} in cart</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <CartPanel cart={cart} byId={byId} setQty={setQty} onClear={() => setCart(new Map())} onDone={(r) => {
        setCart(new Map());
        setDone(r);
      }} />
    </div>
  );
}

function CartPanel({
  cart,
  byId,
  setQty,
  onClear,
  onDone,
}: {
  cart: Cart;
  byId: Map<string, ProductItem>;
  setQty: (id: string, qty: number) => void;
  onClear: () => void;
  onDone: (r: Receipt) => void;
}) {
  const fmt = useFormat();
  const sale = useCreateSale();
  const [who, setWho] = useState<'walkin' | 'member'>('walkin');
  const [memberId, setMemberId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [discount, setDiscount] = useState('');
  const [method, setMethod] = useState<PayMethod>('UPI');
  const [onAccount, setOnAccount] = useState(false);
  const lines = [...cart.entries()].map(([id, qty]) => ({ p: byId.get(id)!, qty })).filter((l) => l.p);
  const gross = lines.reduce((t, l) => t + l.p.price * l.qty, 0);
  const off = Math.min(gross, Number(discount || 0));
  const total = gross - off;
  const memberChosen = who === 'member' && memberId;
  const error = who === 'member' && !memberId ? 'Choose the member' : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!lines.length || error || sale.isPending) return;
    sale.mutate(
      {
        items: lines.map((l) => ({ productId: l.p.id, qty: l.qty })),
        memberId: memberChosen ? memberId : null,
        name,
        phone,
        discount: off,
        method,
        onAccount: !!memberChosen && onAccount,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <Card className={styles.cart} aria-labelledby="cart-title">
      <CardHeader
        id="cart-title"
        title="Cart"
        subtitle={lines.length ? `${lines.reduce((t, l) => t + l.qty, 0)} items` : 'Tap a product to add it'}
        actions={
          lines.length ? (
            <Button size="sm" variant="ghost" icon={Trash2} onClick={onClear}>
              Clear
            </Button>
          ) : undefined
        }
      />
      {lines.length ? (
        <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <ul className={styles.lines} aria-label="Items in cart">
            {lines.map(({ p, qty }) => (
              <li key={p.id} className={styles.line}>
                <span style={{ minWidth: 0 }}>
                  <span className="label" style={{ display: 'block' }}>
                    {p.name}
                  </span>
                  <span className="labelSm muted" style={{ fontWeight: 500 }}>
                    {fmt.money(p.price)} each
                  </span>
                </span>
                <span className={styles.stepper}>
                  <button type="button" aria-label={`One less ${p.name}`} onClick={() => setQty(p.id, qty - 1)}>
                    <Minus size={14} aria-hidden />
                  </button>
                  <span className={styles.qty} aria-label={`${qty} ${p.name}`}>
                    {qty}
                  </span>
                  <button type="button" aria-label={`One more ${p.name}`} disabled={qty >= p.stock} onClick={() => setQty(p.id, qty + 1)}>
                    <Plus size={14} aria-hidden />
                  </button>
                </span>
                <span className="label tabular">{fmt.money(p.price * qty)}</span>
              </li>
            ))}
          </ul>
          <SegmentedControl<'walkin' | 'member'>
            label="Customer"
            block
            options={[
              { value: 'walkin', label: 'Walk-in' },
              { value: 'member', label: 'Member' },
            ]}
            value={who}
            onChange={(v) => {
              setWho(v);
              setOnAccount(false);
            }}
          />
          {who === 'member' ? (
            <MemberSelect label="Member" value={memberId} onChange={setMemberId} />
          ) : (
            <div className={styles.toolbar} style={{ flexWrap: 'nowrap' }}>
              <TextField label="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
              <TextField label="Phone (optional)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          )}
          <TextField label="Discount (₹, optional)" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/\D/g, ''))} />
          {memberChosen ? (
            <Checkbox label="Add to member’s balance" description="They pay later; it shows in Dues" checked={onAccount} onChange={setOnAccount} />
          ) : null}
          {!onAccount ? <SegmentedControl<PayMethod> label="Payment method" block options={[{ value: 'UPI', label: 'UPI' }, { value: 'Cash', label: 'Cash' }, { value: 'Card', label: 'Card' }]} value={method} onChange={setMethod} /> : null}
          <div className={styles.totalRow}>
            <span>Total</span>
            <span className="tabular">{fmt.money(total)}</span>
          </div>
          {off ? <p className="labelSm muted">Includes {fmt.money(off)} discount</p> : null}
          {sale.isError ? (
            <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)', fontWeight: 600 }}>
              {sale.error instanceof Error ? sale.error.message : 'Couldn’t complete the sale.'}
            </p>
          ) : null}
          <Button variant="primary" size="lg" type="submit" block disabled={!!error || sale.isPending}>
            {sale.isPending ? 'Saving…' : onAccount ? `Add ${fmt.money(total)} to balance` : `Complete sale · ${fmt.money(total)}`}
          </Button>
          {error ? <p className="labelSm muted">{error}</p> : null}
        </form>
      ) : (
        <EmptyState compact icon={ShoppingBag} title="Cart is empty" />
      )}
    </Card>
  );
}

function SaleDone({ receipt, onNew }: { receipt: Receipt; onNew: () => void }) {
  const fmt = useFormat();
  const gym = useGym();
  return (
    <Card style={{ maxWidth: 560 }}>
      <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
        <span style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: '50%', background: 'var(--status-success-bg)', color: 'var(--status-success-fg)' }} aria-hidden>
          <CircleCheck size={22} />
        </span>
        <p className="title2">{receipt.onAccount ? `${fmt.money(receipt.total)} added to ${receipt.customerName}’s balance` : `Sale complete · ${fmt.money(receipt.total)}`}</p>
        <p className="bodySm muted">Receipt {receipt.number}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <ButtonLink to={`/receipts/${receipt.id}`} icon={FileText}>
            View receipt
          </ButtonLink>
          {receipt.customerPhone ? (
            <ButtonAnchor href={whatsappLink(receipt.customerPhone, receiptMessage(receipt, gym.name, fmt))} icon={MessageCircle}>
              Send on WhatsApp
            </ButtonAnchor>
          ) : null}
          <Button variant="primary" onClick={onNew}>
            New sale
          </Button>
        </div>
      </div>
    </Card>
  );
}
