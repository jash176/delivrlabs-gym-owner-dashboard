import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { PageHeader, PageStack } from '@/components/layout/page-header';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MemberSelect } from '@/components/members/member-select';
import { SegmentedControl, SelectField, TextField } from '@/components/ui/inputs';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeature } from '@/features/use-feature';
import { usePlans, useAddMember, useInquiry, useMemberIndex, useOffers, type PayMethod, type PlanOption } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { addDaysISO, todayISO } from '@/lib/dates';
import { checkOffer, offerAdjustment, offerValueText } from '@/lib/offers';

import styles from './forms.module.css';

type Plan = PlanOption;

const methodOptions = [
  { value: 'UPI', label: 'UPI' },
  { value: 'Cash', label: 'Cash' },
  { value: 'Card', label: 'Card' },
] as const;

type Prefill = { firstName: string; lastName: string; phone: string; referrerId: string; fromInquiryId: string | null; fromName: string | null };

/** Add member; `?fromInquiry=<id>` converts an inquiry (prefilled, referral carried over). */
export function NewMemberPage() {
  const [params] = useSearchParams();
  const fromInquiry = params.get('fromInquiry');
  const q = useInquiry(fromInquiry ?? '');
  const plans = usePlans();
  if ((fromInquiry && q.status === 'loading') || !plans.data)
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading inquiry…
        </span>
        <Skeleton height={480} radius="var(--radius-lg)" style={{ maxWidth: 640 }} />
      </PageStack>
    );
  const item = fromInquiry ? q.data?.item : null;
  const [first, ...rest] = (item?.name ?? '').split(' ');
  const prefill: Prefill = {
    firstName: item ? first : '',
    lastName: item ? rest.join(' ') : '',
    phone: item?.phone ?? '',
    referrerId: item?.referrer?.memberId ?? '',
    fromInquiryId: item?.id ?? null,
    fromName: item?.name ?? null,
  };
  return <NewMemberForm key={prefill.fromInquiryId ?? 'new'} prefill={prefill} plans={plans.data} />;
}

function NewMemberForm({ prefill, plans }: { prefill: Prefill; plans: Plan[] }) {
  const fmt = useFormat();
  const referrals = useFeature('owner_referrals');
  const [referrerId, setReferrerId] = useState(prefill.referrerId);
  const offersQ = useOffers();
  const [offerId, setOfferId] = useState('');
  const navigate = useNavigate();
  const index = useMemberIndex();
  const add = useAddMember();
  const [f, setF] = useState({ firstName: prefill.firstName, lastName: prefill.lastName, gender: 'F', phone: prefill.phone, birthday: '', planId: plans[0]?.id ?? '', startOn: todayISO() });
  const [paid, setPaid] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('UPI');
  const [submitted, setSubmitted] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const plan = plans.find((p) => p.id === f.planId) ?? plans[0];
  const eligibleOffers = (offersQ.data?.rows ?? []).filter((o) => checkOffer(o, { today: todayISO(), planId: plan.id, kind: 'new', redemptions: o.redeemed }).ok);
  const offer = eligibleOffers.find((o) => o.id === offerId) ?? null;
  const adj = offer ? offerAdjustment(offer, plan.price) : { discounts: [], extraDays: [] };
  const discount = Math.min(plan.price, adj.discounts.reduce((t, d) => t + d.amount, 0));
  const bonusDays = adj.extraDays.reduce((t, d) => t + d.days, 0);
  const price = plan.price - discount;
  const paidValue = paid ?? String(price);
  const paidNum = Number(paidValue || 0);
  const digits = f.phone.replace(/\D/g, '');
  const duplicate = digits.length >= 10 ? index.data?.find((m) => m.phone.replace(/\D/g, '').endsWith(digits.slice(-10))) : undefined;

  const errors = {
    firstName: f.firstName.trim().length < 2 ? 'Enter a first name' : undefined,
    lastName: f.lastName.trim().length < 1 ? 'Enter a last name' : undefined,
    phone: digits.length < 10 ? 'Enter a 10-digit phone number' : undefined,
    birthday: !f.birthday ? 'Enter a date of birth' : f.birthday >= todayISO() ? 'Date of birth must be in the past' : undefined,
    paid: paidNum > price ? `That’s more than the price (${fmt.money(price)})` : undefined,
  };
  const invalid = Object.values(errors).some(Boolean);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (invalid || add.isPending) return;
    add.mutate(
      { ...f, gender: f.gender as 'M' | 'F', paid: paidNum, method, referrerId: referrerId || null, fromInquiryId: prefill.fromInquiryId, offerId: offer?.id ?? null },
      { onSuccess: ({ id }) => navigate(`/members/${id}`) },
    );
  };

  return (
    <PageStack className="fadeIn">
      <PageHeader
        back={prefill.fromInquiryId ? { to: `/inquiries/${prefill.fromInquiryId}`, label: prefill.fromName ?? 'Inquiry' } : { to: '/members', label: 'Members' }}
        description={
          prefill.fromInquiryId
            ? `Converting ${prefill.fromName} from an inquiry to a member. The inquiry will be marked converted.`
            : 'Sign up a new member and take their first payment. A receipt is created automatically.'
        }
      />
      <Card className={styles.formCard}>
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={styles.row}>
            <TextField label="First name" autoComplete="off" value={f.firstName} onChange={(e) => set('firstName')(e.target.value)} error={submitted ? errors.firstName : undefined} />
            <TextField label="Last name" autoComplete="off" value={f.lastName} onChange={(e) => set('lastName')(e.target.value)} error={submitted ? errors.lastName : undefined} />
          </div>
          <div className={styles.row}>
            <TextField
              label="Phone"
              type="tel"
              inputMode="tel"
              placeholder="+91 98765 43210"
              value={f.phone}
              onChange={(e) => set('phone')(e.target.value)}
              error={submitted ? errors.phone : undefined}
              hint={duplicate ? `Already a member: ${duplicate.name} has this number.` : undefined}
            />
            <TextField label="Date of birth" type="date" max={todayISO()} value={f.birthday} onChange={(e) => set('birthday')(e.target.value)} error={submitted ? errors.birthday : undefined} />
          </div>
          <div className={styles.row}>
            <SelectField
              label="Gender"
              value={f.gender}
              onChange={set('gender')}
              options={[
                { value: 'F', label: 'Female' },
                { value: 'M', label: 'Male' },
              ]}
            />
            <TextField label="Starts on" type="date" value={f.startOn} onChange={(e) => set('startOn')(e.target.value)} />
          </div>
          {referrals.enabled ? (
            <MemberSelect
              label="Referred by a member? (optional)"
              value={referrerId}
              onChange={setReferrerId}
              hint={referrerId ? 'You’ll be asked to reward them once this member’s first payment is in.' : undefined}
            />
          ) : null}
          <SelectField
            label="Plan"
            value={f.planId}
            onChange={(v) => {
              set('planId')(v);
              setPaid(null);
            }}
            options={plans.map((p) => ({ value: p.id, label: `${p.name} · ${fmt.money(p.price)}` }))}
            hint={`Runs until ${fmt.date(addDaysISO(f.startOn || todayISO(), plan.months * 30 + bonusDays))}${bonusDays ? ` (includes ${bonusDays} bonus days)` : ''}`}
          />
          {eligibleOffers.length ? (
            <SelectField
              label="Apply offer (optional)"
              value={offer?.id ?? ''}
              onChange={(v) => {
                setOfferId(v);
                setPaid(null);
              }}
              options={[{ value: '', label: 'No offer' }, ...eligibleOffers.map((o) => ({ value: o.id, label: `${o.code} · ${offerValueText(o, fmt.money)}` }))]}
            />
          ) : null}
          <div className={styles.row}>
            <TextField
              label="Collected now (₹)"
              inputMode="numeric"
              value={paidValue}
              onChange={(e) => setPaid(e.target.value.replace(/\D/g, ''))}
              error={submitted ? errors.paid : undefined}
              hint={`${discount ? `${fmt.money(plan.price)} − ${fmt.money(discount)} offer = ${fmt.money(price)}. ` : ''}${paidNum < price ? `${fmt.money(price - paidNum)} will show as due` : 'Paid in full'}`}
            />
            <div className={styles.field}>
              <span className="label">Payment method</span>
              <SegmentedControl<PayMethod> label="Payment method" block options={methodOptions} value={method} onChange={setMethod} />
            </div>
          </div>
          {add.isError ? (
            <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)' }}>
              Couldn’t add the member. Please try again.
            </p>
          ) : null}
          <div className={styles.actions}>
            <ButtonLink to="/members" variant="ghost">
              Cancel
            </ButtonLink>
            <Button variant="primary" type="submit" disabled={add.isPending}>
              {add.isPending ? 'Adding…' : 'Add member'}
            </Button>
          </div>
        </form>
      </Card>
    </PageStack>
  );
}
