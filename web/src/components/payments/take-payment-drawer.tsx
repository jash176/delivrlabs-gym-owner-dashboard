import { CircleCheck, FileText, MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useGym } from '@/app/config-context';
import { Button, ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/empty-state';
import { Checkbox, SegmentedControl, SelectField, TextField } from '@/components/ui/inputs';
import { StatusPill } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import {
  usePlans,
  useMemberIndex,
  usePaymentContext,
  useTakePayment,
  type PaymentMode,
  type PayMethod,
  type Receipt,
} from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { termLabel } from '@/lib/labels';
import { checkOffer, offerAdjustment, offerValueText } from '@/lib/offers';
import { creditAdjustments, quotePayment, renewalStart } from '@/lib/payment-quote';
import { receiptMessage, whatsappLink } from '@/lib/receipt-text';

import styles from './take-payment.module.css';

const METHODS = [
  { value: 'UPI', label: 'UPI' },
  { value: 'Cash', label: 'Cash' },
  { value: 'Card', label: 'Card' },
] as const;

/**
 * The one way to take a membership payment. "Renew / extend" starts a new term on any plan
 * (days go up); "Pay balance" clears what's owed without adding days. Always issues a receipt.
 */
export function TakePaymentDrawer({
  open,
  onClose,
  memberId,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  memberId?: string;
  mode?: PaymentMode;
}) {
  return (
    <Drawer open={open} onClose={onClose} title="Take payment">
      {open ? <Body key={`${memberId ?? ''}:${mode ?? ''}`} initialMember={memberId} initialMode={mode} onClose={onClose} /> : null}
    </Drawer>
  );
}

function Body({ initialMember, initialMode, onClose }: { initialMember?: string; initialMode?: PaymentMode; onClose: () => void }) {
  const [memberId, setMemberId] = useState(initialMember ?? '');
  const [done, setDone] = useState<Receipt | null>(null);
  if (done) return <Done receipt={done} onClose={onClose} />;
  return (
    <>
      {!initialMember ? <MemberPicker value={memberId} onChange={setMemberId} /> : null}
      {memberId ? <PaymentForm key={memberId} memberId={memberId} initialMode={initialMode} onDone={setDone} onCancel={onClose} /> : null}
    </>
  );
}

function MemberPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const index = useMemberIndex();
  return (
    <SelectField
      label="Member"
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: index.data ? 'Choose a member…' : 'Loading members…' },
        ...(index.data ?? []).map((m) => ({ value: m.id, label: `${m.name} · ${m.phone}${m.amountDue > 0 ? ' · owes' : ''}` })),
      ]}
    />
  );
}

function PaymentForm({
  memberId,
  initialMode,
  onDone,
  onCancel,
}: {
  memberId: string;
  initialMode?: PaymentMode;
  onDone: (r: Receipt) => void;
  onCancel: () => void;
}) {
  const fmt = useFormat();
  const ctx = usePaymentContext(memberId);
  const plansQ = usePlans();
  const pay = useTakePayment();
  const [mode, setMode] = useState<PaymentMode | null>(initialMode ?? null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [startOn, setStartOn] = useState<string | null>(null);
  const [amount, setAmount] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('UPI');
  const [note, setNote] = useState('');
  /** Credits the owner chose not to use this time (all are used by default). */
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set());
  const [offerId, setOfferId] = useState('');

  if (ctx.status === 'error') return <ErrorState compact error={ctx.error} onRetry={ctx.retry} />;
  if (!ctx.data || !plansQ.data)
    return (
      <div style={{ display: 'grid', gap: 12 }} aria-busy="true">
        <span className="srOnly" role="status">
          Loading member…
        </span>
        <Skeleton height={72} />
        <Skeleton height={36} />
        <Skeleton height={120} />
      </div>
    );

  const { member: m, today } = ctx.data;
  const owedNow = m.carried + (m.status === 'lapsed' ? 0 : Math.max(0, m.price - m.paidAmount));
  // Default: pay the balance when they owe on a running term; otherwise renew.
  const effMode: PaymentMode = mode ?? (owedNow > 0 && m.daysLeft > 7 ? 'balance' : 'renew');
  // The member's own plan stays selectable even if the gym no longer sells it.
  const planOptions = plansQ.data.some((p) => p.id === ctx.data!.planId) ? plansQ.data : [ctx.data.currentPlan, ...plansQ.data];
  const effPlan = planOptions.find((p) => p.id === (planId ?? ctx.data!.planId)) ?? planOptions[0];
  const defaultStart = renewalStart(m, today);
  const credits = ctx.data.credits;
  const usedCredits = effMode === 'renew' ? credits.filter((c) => !skipped.has(c.id)) : [];
  const eligibleOffers =
    effMode === 'renew' ? ctx.data.offers.filter((o) => checkOffer(o, { today, planId: effPlan.id, kind: 'renew', redemptions: o.redemptions }).ok) : [];
  // A plan switch can make the chosen offer stop applying: then it's simply not used.
  const offer = eligibleOffers.find((o) => o.id === offerId) ?? null;
  const fromOffer = offer ? offerAdjustment(offer, effPlan.price) : { discounts: [], extraDays: [] };
  const fromCredits = creditAdjustments(usedCredits, effPlan.price);
  const adj = { discounts: [...fromOffer.discounts, ...fromCredits.discounts], extraDays: [...fromOffer.extraDays, ...fromCredits.extraDays] };
  const quote = quotePayment({
    mode: effMode,
    today,
    member: m,
    plan: effMode === 'renew' ? effPlan : undefined,
    startOn: startOn ?? undefined,
    amount: amount === null ? Number.MAX_SAFE_INTEGER : Number(amount || 0),
    discounts: adj.discounts,
    extraDays: adj.extraDays,
  });
  const amountValue = amount ?? String(quote.total);
  const typed = Number(amountValue || 0);
  const error =
    typed > quote.total
      ? `That’s more than what’s owed (${fmt.money(quote.total)})`
      : effMode === 'balance' && typed <= 0
        ? 'Enter the amount received'
        : undefined;
  const nothingOwed = effMode === 'balance' && quote.total === 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (error || nothingOwed || pay.isPending) return;
    pay.mutate(
      {
        memberId,
        mode: effMode,
        planId: effMode === 'renew' ? effPlan.id : undefined,
        startOn: effMode === 'renew' ? (startOn ?? undefined) : undefined,
        amount: typed,
        method,
        note,
        creditIds: usedCredits.map((c) => c.id),
        offerId: offer?.id ?? null,
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.member}>
        <div>
          <p className="label">{ctx.data.name}</p>
          <p className="labelSm muted" style={{ fontWeight: 500 }}>
            {m.planName} · {termLabel(m.daysLeft)} ({fmt.date(m.endOn)})
          </p>
        </div>
        <div className={styles.memberRight}>
          <StatusPill status={m.status} />
          <span className={owedNow > 0 ? styles.owes : 'labelSm muted'}>{owedNow > 0 ? `Owes ${fmt.money(owedNow)}` : 'Nothing owed'}</span>
        </div>
      </div>

      <div className={styles.field}>
        <span className="label">What is this payment for?</span>
        <SegmentedControl<PaymentMode>
          label="Payment for"
          block
          options={[
            { value: 'renew', label: 'Renew / extend' },
            { value: 'balance', label: 'Pay balance' },
          ]}
          value={effMode}
          onChange={(v) => {
            setMode(v);
            setAmount(null);
          }}
        />
      </div>

      {effMode === 'renew' ? (
        <>
          <div className={styles.row}>
            <SelectField
              label="Plan"
              value={effPlan.id}
              onChange={(v) => {
                setPlanId(v);
                setAmount(null);
              }}
              options={planOptions.map((p) => ({ value: p.id, label: `${p.name} · ${fmt.money(p.price)}` }))}
              hint={effPlan.id !== ctx.data.planId ? `Switching from ${m.planName}` : undefined}
            />
            <TextField
              label="New term starts"
              type="date"
              value={startOn ?? defaultStart}
              onChange={(e) => setStartOn(e.target.value || null)}
              hint={m.daysLeft > 0 && !startOn ? 'Right after the current term' : undefined}
            />
          </div>
          {eligibleOffers.length ? (
            <SelectField
              label="Apply offer"
              value={offer?.id ?? ''}
              onChange={(v) => {
                setOfferId(v);
                setAmount(null);
              }}
              options={[{ value: '', label: 'No offer' }, ...eligibleOffers.map((o) => ({ value: o.id, label: `${o.code} · ${offerValueText(o, fmt.money)}` }))]}
            />
          ) : null}
          {credits.length ? (
            <fieldset className={styles.credits}>
              <legend className="label">Rewards to use</legend>
              {credits.map((c) => (
                <Checkbox
                  key={c.id}
                  label={c.label}
                  description={c.kind === 'days' ? `+${c.value} free days` : c.kind === 'amount' ? `${fmt.money(c.value)} off` : `${c.value}% off`}
                  checked={!skipped.has(c.id)}
                  onChange={(on) => {
                    const next = new Set(skipped);
                    if (on) next.delete(c.id);
                    else next.add(c.id);
                    setSkipped(next);
                    setAmount(null);
                  }}
                />
              ))}
            </fieldset>
          ) : null}
          {quote.term ? (
            <p className={styles.preview} role="status">
              <strong>
                {fmt.date(quote.term.startOn)} → {fmt.date(quote.term.endOn)}
              </strong>{' '}
              · {quote.term.days} days added
            </p>
          ) : null}
        </>
      ) : nothingOwed ? (
        <p className={styles.info}>{ctx.data.firstName} doesn’t owe anything. Choose “Renew / extend” to add days.</p>
      ) : (
        <p className={styles.info}>No days are added. This clears what {ctx.data.firstName} owes on their membership.</p>
      )}

      {!nothingOwed ? (
        <>
          <dl className={styles.lines} aria-label="Summary">
            {quote.lines.map((l, i) => (
              <div key={i} className={styles.line}>
                <dt>
                  {l.label}
                  {l.period ? (
                    <span className={styles.sub}>
                      {fmt.date(l.period.startOn)} – {fmt.date(l.period.endOn)}
                    </span>
                  ) : null}
                </dt>
                <dd>{l.days ? `+${l.days} days` : l.amount < 0 ? `−${fmt.money(-l.amount)}` : fmt.money(l.amount)}</dd>
              </div>
            ))}
            <div className={`${styles.line} ${styles.total}`}>
              <dt>Total</dt>
              <dd>{fmt.money(quote.total)}</dd>
            </div>
          </dl>

          <div className={styles.row}>
            <TextField
              label="Collected now (₹)"
              inputMode="numeric"
              value={amountValue}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              error={error}
              hint={!error ? (typed < quote.total ? `${fmt.money(quote.total - typed)} will stay due` : 'Paid in full') : undefined}
            />
            <div className={styles.field}>
              <span className="label">Method</span>
              <SegmentedControl<PayMethod> label="Payment method" block options={METHODS} value={method} onChange={setMethod} />
            </div>
          </div>
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid by brother, cheque no." />
        </>
      ) : null}

      {pay.isError ? (
        <p role="alert" className={styles.err}>
          {pay.error instanceof Error ? pay.error.message : 'Couldn’t save the payment.'} Please try again.
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={pay.isPending || nothingOwed || !!error}>
          {pay.isPending ? 'Saving…' : typed > 0 ? `Collect ${fmt.money(typed)}` : 'Renew, collect later'}
        </Button>
      </div>
    </form>
  );
}

function Done({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const fmt = useFormat();
  const gym = useGym();
  const term = receipt.lines.find((l) => l.kind === 'term' && l.period);
  return (
    <div className={styles.done} role="status">
      <span className={styles.doneIcon} aria-hidden>
        <CircleCheck size={22} />
      </span>
      <p className="title2">{receipt.paid > 0 ? `${fmt.money(receipt.paid)} received` : 'Membership renewed'}</p>
      <p className="bodySm muted">
        Receipt {receipt.number}
        {term?.period ? ` · active until ${fmt.date(term.period.endOn)}` : ''}
        {receipt.balanceAfter ? ` · ${fmt.money(receipt.balanceAfter)} still due` : ''}
      </p>
      <div className={styles.doneActions}>
        <ButtonLink to={`/receipts/${receipt.id}`} icon={FileText} onClick={onClose}>
          View receipt
        </ButtonLink>
        {receipt.customerPhone ? (
          <ButtonAnchor href={whatsappLink(receipt.customerPhone, receiptMessage(receipt, gym.name, fmt))} icon={MessageCircle}>
            Send on WhatsApp
          </ButtonAnchor>
        ) : null}
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
