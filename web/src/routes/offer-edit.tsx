import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';

import { useGym } from '@/app/config-context';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/empty-state';
import { Checkbox, SegmentedControl, TextArea, TextField } from '@/components/ui/inputs';
import { Skeleton } from '@/components/ui/skeleton';
import { useOffer, usePlans, useSaveOffer, type Offer } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { addDaysISO, todayISO } from '@/lib/dates';
import { fillTemplate, offerValueText, suggestCode, type OfferType } from '@/lib/offers';

import forms from './forms.module.css';
import styles from './offers.module.css';

const TYPES = [
  { value: 'percent', label: '% off' },
  { value: 'amount', label: '₹ off' },
  { value: 'days', label: 'Free days' },
  { value: 'joining', label: 'Joining fee off' },
] as const;

const DEFAULT_MESSAGE = 'Hi {name}! {gym} has a special for you: {offer}. Use code {code} at the desk. Valid till {validTill}.';

type Draft = Omit<Offer, 'id' | 'createdOn' | 'maxRedemptions' | 'value'> & { value: string; maxRedemptions: string; codeTouched: boolean };

const blank = (): Draft => ({
  title: '',
  type: 'percent',
  value: '20',
  plans: [],
  forNew: true,
  forRenewals: true,
  validFrom: todayISO(),
  validTo: addDaysISO(todayISO(), 30),
  code: '',
  codeTouched: false,
  maxRedemptions: '',
  message: DEFAULT_MESSAGE,
});

/** /offers/new and /offers/:id/edit */
export function OfferEditPage() {
  const { id } = useParams();
  const q = useOffer(id ?? '');
  if (id && q.status === 'loading')
    return (
      <PageStack>
        <Skeleton height={520} radius="var(--radius-lg)" style={{ maxWidth: 640 }} />
      </PageStack>
    );
  if (id && (q.status === 'error' || !q.data))
    return (
      <Card>
        <ErrorState title="Couldn’t load this offer" error={q.error ?? new Error('Offer not found')} onRetry={q.retry} />
      </Card>
    );
  const o = q.data?.offer;
  const initial: Draft = o
    ? { ...o, value: String(o.value), maxRedemptions: o.maxRedemptions ? String(o.maxRedemptions) : '', codeTouched: true }
    : blank();
  return <OfferForm key={o?.id ?? 'new'} id={o?.id} initial={initial} />;
}

function OfferForm({ id, initial }: { id?: string; initial: Draft }) {
  const fmt = useFormat();
  const gym = useGym();
  const navigate = useNavigate();
  const save = useSaveOffer();
  const PLAN_OPTIONS = usePlans().data ?? [];
  const [d, setD] = useState<Draft>(initial);
  const [submitted, setSubmitted] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const code = d.codeTouched ? d.code : suggestCode(d.title);
  const value = Number(d.value);

  const errors = {
    title: d.title.trim().length < 3 ? 'Give the offer a name' : undefined,
    value:
      !(value > 0) ? 'Enter a value' : d.type === 'percent' && value > 100 ? 'Up to 100%' : d.type === 'days' && value > 365 ? 'Up to 365 days' : undefined,
    audience: !d.forNew && !d.forRenewals ? 'Pick at least one' : undefined,
    dates: d.validTo < d.validFrom ? 'Ends before it starts' : undefined,
    code: !/^[A-Z0-9]{3,12}$/.test(code) ? 'Use 3–12 letters or numbers' : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);
  const preview = fillTemplate(d.message, {
    name: 'Riya',
    offer: offerValueText({ type: d.type, value: value || 0 }, fmt.money),
    code: code || 'CODE',
    validTill: fmt.date(d.validTo, 'short'),
    gym: gym.shortName,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (invalid || save.isPending) return;
    save.mutate(
      {
        id,
        title: d.title.trim(),
        type: d.type,
        value,
        plans: d.plans,
        forNew: d.type === 'joining' ? true : d.forNew,
        forRenewals: d.type === 'joining' ? false : d.forRenewals,
        validFrom: d.validFrom,
        validTo: d.validTo,
        code,
        maxRedemptions: d.maxRedemptions ? Number(d.maxRedemptions) : null,
        message: d.message,
      },
      { onSuccess: (r) => navigate(`/offers/${r.id}`) },
    );
  };
  const err = (k: keyof typeof errors) => (submitted ? errors[k] : undefined);

  return (
    <PageStack className="fadeIn">
      <PageHeader back={id ? { to: `/offers/${id}`, label: initial.title } : { to: '/offers', label: 'Offers' }} description={id ? 'Edit this offer.' : 'Set it up once, then send it on WhatsApp and apply it at the desk.'} />
      <form className={forms.form} onSubmit={submit} noValidate style={{ maxWidth: 760 }}>
        <Card aria-labelledby="of-what">
          <CardHeader id="of-what" title="The offer" />
          <TextField label="Name" placeholder="e.g. New Year 20% off" value={d.title} onChange={(e) => set('title', e.target.value)} error={err('title')} />
          <div className={forms.field}>
            <span className="label">Type</span>
            <SegmentedControl<OfferType> label="Offer type" block options={TYPES} value={d.type} onChange={(v) => set('type', v)} />
          </div>
          <div className={forms.row}>
            <TextField
              label={d.type === 'percent' ? 'Percent off' : d.type === 'days' ? 'Free days' : 'Amount off (₹)'}
              inputMode="numeric"
              value={d.value}
              onChange={(e) => set('value', e.target.value.replace(/\D/g, ''))}
              error={err('value')}
              hint={!err('value') && value > 0 ? offerValueText({ type: d.type, value }, fmt.money) : undefined}
            />
            <TextField
              label="Code"
              value={code}
              onChange={(e) => setD((x) => ({ ...x, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), codeTouched: true }))}
              error={err('code')}
              hint={!d.codeTouched ? 'Suggested from the name' : undefined}
            />
          </div>
        </Card>

        <Card aria-labelledby="of-who">
          <CardHeader id="of-who" title="Who it’s for" />
          {d.type !== 'joining' ? (
            <div className={styles.checks} role="group" aria-label="Applies to">
              <Checkbox label="New members" checked={d.forNew} onChange={(v) => set('forNew', v)} />
              <Checkbox label="Renewals" checked={d.forRenewals} onChange={(v) => set('forRenewals', v)} />
            </div>
          ) : (
            <p className="bodySm muted">Joining offers apply to new members only.</p>
          )}
          {err('audience') ? <p className="bodySm" style={{ color: 'var(--status-danger-fg)', fontWeight: 600 }}>{err('audience')}</p> : null}
          <div className={styles.checks} role="group" aria-label="Plans">
            {PLAN_OPTIONS.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                checked={d.plans.length === 0 || d.plans.includes(p.id)}
                onChange={(on) => {
                  const all = PLAN_OPTIONS.map((x) => x.id as string);
                  const current = d.plans.length ? d.plans : all;
                  const next = on ? [...new Set([...current, p.id])] : current.filter((x) => x !== p.id);
                  set('plans', next.length === all.length ? [] : next);
                }}
              />
            ))}
          </div>
          <div className={forms.row}>
            <TextField label="Starts" type="date" value={d.validFrom} onChange={(e) => set('validFrom', e.target.value)} />
            <TextField label="Ends" type="date" value={d.validTo} onChange={(e) => set('validTo', e.target.value)} error={err('dates')} />
          </div>
          <TextField
            label="Limit (optional)"
            inputMode="numeric"
            placeholder="No limit"
            value={d.maxRedemptions}
            onChange={(e) => set('maxRedemptions', e.target.value.replace(/\D/g, ''))}
            hint="Stop after this many uses"
          />
        </Card>

        <Card aria-labelledby="of-msg">
          <CardHeader id="of-msg" title="WhatsApp message" subtitle="Placeholders: {name} {offer} {code} {validTill} {gym}" />
          <TextArea label="Message" value={d.message} rows={4} onChange={(e) => set('message', e.target.value)} />
          <div className={styles.chat} aria-label="Message preview">
            <div className={styles.bubble}>
              {preview}
              <span className={styles.bubbleTime} aria-hidden>
                10:24
              </span>
            </div>
          </div>
        </Card>

        {save.isError ? (
          <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)', fontWeight: 600 }}>
            {save.error instanceof Error ? save.error.message : 'Couldn’t save the offer.'}
          </p>
        ) : null}
        <div className={forms.actions}>
          <ButtonLink to={id ? `/offers/${id}` : '/offers'} variant="ghost">
            Cancel
          </ButtonLink>
          <Button variant="primary" type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : id ? 'Save changes' : 'Create offer'}
          </Button>
        </div>
      </form>
    </PageStack>
  );
}
