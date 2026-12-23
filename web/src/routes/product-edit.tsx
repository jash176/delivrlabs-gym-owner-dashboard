import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Checkbox, SelectField, TextField } from '@/components/ui/inputs';
import { Skeleton } from '@/components/ui/skeleton';
import { PRODUCT_CATEGORIES, useProduct, useSaveProduct, type ProductCategory } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import forms from './forms.module.css';

type Draft = { name: string; category: ProductCategory; unit: string; price: string; cost: string; lowAt: string; opening: string; active: boolean };

/** /store/products/new and /store/products/:id/edit */
export function ProductEditPage() {
  const { id } = useParams();
  const q = useProduct(id ?? '');
  if (id && q.status === 'loading') return <Skeleton height={440} radius="var(--radius-lg)" style={{ maxWidth: 640 }} />;
  if (id && !q.data)
    return (
      <Card>
        <ErrorState title="Couldn’t load this product" error={q.error ?? new Error('Product not found')} onRetry={q.retry} />
      </Card>
    );
  const p = q.data?.product;
  const initial: Draft = p
    ? { name: p.name, category: p.category, unit: p.unit, price: String(p.price), cost: p.cost === null ? '' : String(p.cost), lowAt: String(p.lowAt), opening: '', active: p.active }
    : { name: '', category: 'Supplements', unit: '', price: '', cost: '', lowAt: '5', opening: '', active: true };
  return <ProductForm key={p?.id ?? 'new'} id={p?.id} initial={initial} />;
}

function ProductForm({ id, initial }: { id?: string; initial: Draft }) {
  const fmt = useFormat();
  const navigate = useNavigate();
  const save = useSaveProduct();
  const [d, setD] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof Draft>(k: K) => (v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const num = (s: string) => s.replace(/\D/g, '');
  const price = Number(d.price);
  const cost = d.cost ? Number(d.cost) : null;
  const errors = {
    name: d.name.trim().length < 2 ? 'Add a name' : undefined,
    price: !(price > 0) ? 'Enter a selling price' : undefined,
    cost: cost !== null && cost > price ? 'Cost is above the price (you’d lose money)' : undefined,
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.name || errors.price || save.isPending) return;
    save.mutate(
      { id, name: d.name, category: d.category, unit: d.unit, price, cost, lowAt: Number(d.lowAt || 0), active: d.active, openingStock: Number(d.opening || 0) },
      { onSuccess: (r) => navigate(`/store/products/${r.id}`) },
    );
  };
  return (
    <PageStack className="fadeIn">
      <PageHeader back={id ? { to: `/store/products/${id}`, label: initial.name } : { to: '/store/products', label: 'Products' }} description={id ? 'Edit this product.' : 'Add something you sell at the desk.'} />
      <Card className={forms.formCard}>
        <form className={forms.form} onSubmit={submit} noValidate>
          <TextField label="Name" placeholder="e.g. Whey protein" value={d.name} onChange={(e) => set('name')(e.target.value)} error={submitted ? errors.name : undefined} />
          <div className={forms.row}>
            <SelectField label="Category" value={d.category} onChange={(v) => set('category')(v as ProductCategory)} options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: c }))} />
            <TextField label="Pack size / unit" placeholder="e.g. 1 kg tub" value={d.unit} onChange={(e) => set('unit')(e.target.value)} />
          </div>
          <div className={forms.row}>
            <TextField label="Selling price (₹)" inputMode="numeric" value={d.price} onChange={(e) => set('price')(num(e.target.value))} error={submitted ? errors.price : undefined} />
            <TextField
              label="Cost price (₹, optional)"
              inputMode="numeric"
              value={d.cost}
              onChange={(e) => set('cost')(num(e.target.value))}
              error={errors.cost}
              hint={!errors.cost && cost !== null && price > 0 ? `${Math.round(((price - cost) / price) * 100)}% margin · ${fmt.money(price - cost)} per unit` : undefined}
            />
          </div>
          <div className={forms.row}>
            <TextField label="Warn when stock is at or below" inputMode="numeric" value={d.lowAt} onChange={(e) => set('lowAt')(num(e.target.value))} />
            {!id ? <TextField label="Opening stock" inputMode="numeric" value={d.opening} onChange={(e) => set('opening')(num(e.target.value))} hint="How many you have now" /> : <span />}
          </div>
          {id ? <Checkbox label="Active" description="Inactive products are hidden from the Sell screen" checked={d.active} onChange={set('active')} /> : null}
          {save.isError ? <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)', fontWeight: 600 }}>{save.error instanceof Error ? save.error.message : 'Couldn’t save.'}</p> : null}
          <div className={forms.actions}>
            <ButtonLink to={id ? `/store/products/${id}` : '/store/products'} variant="ghost">
              Cancel
            </ButtonLink>
            <Button variant="primary" type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : id ? 'Save changes' : 'Add product'}
            </Button>
          </div>
        </form>
      </Card>
    </PageStack>
  );
}
