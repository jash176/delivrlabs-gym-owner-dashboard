// Take a payment (renew / pay balance) or add a member with their first payment.
// The browser sends what the owner chose (plan, start, amount, credits, offer); this function
// reloads the member, plan, credits and offer from the database, recomputes the quote with the
// same rules the app uses (lib/payment-quote.ts, lib/offers.ts), and hands the result to the
// apply_payment() SQL function, which writes everything in one transaction.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.121.0';

import { adminClient, HttpError, json, requireUser, serve } from '../_shared/http.ts';
import { addDaysISO } from '../_shared/lib/dates.ts';
import { daysBetweenISO, memberStatusOn } from '../_shared/lib/member-status.ts';
import { checkOffer, offerAdjustment, type OfferLike } from '../_shared/lib/offers.ts';
import { creditAdjustments, quotePayment, type PaymentMode, type QuotePlan } from '../_shared/lib/payment-quote.ts';
import { referralCodeFor } from '../_shared/lib/referral-code.ts';

const METHODS = ['UPI', 'Cash', 'Card'];

type TakeInput = {
  memberId: string;
  mode: PaymentMode;
  planId?: string;
  startOn?: string;
  amount: number;
  method: string;
  note?: string;
  creditIds?: string[];
  offerId?: string | null;
};
type AddInput = {
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  phone: string;
  birthday: string;
  planId: string;
  startOn: string;
  paid: number;
  method: string;
  referrerId?: string | null;
  fromInquiryId?: string | null;
  offerId?: string | null;
};
type Body = { gymId: string } & ({ kind: 'take'; input: TakeInput } | { kind: 'add'; input: AddInput });

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** A start date the owner could reasonably pick: a valid date within [from, to]. */
function checkStart(startOn: string | undefined, from: string, to: string): void {
  if (startOn === undefined || startOn === '') return;
  if (!ISO.test(startOn) || Number.isNaN(Date.parse(`${startOn}T00:00:00Z`))) throw new HttpError(400, 'Pick a valid start date');
  if (startOn < from || startOn > to) throw new HttpError(400, 'The start date is too far from today');
}

async function one<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>, notFound: string): Promise<T> {
  const { data, error } = await q;
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, notFound);
  return data;
}

async function loadPlan(admin: SupabaseClient, gymId: string, planId: string, mustBeOnSale: boolean): Promise<QuotePlan> {
  const p = await one<{ id: string; name: string; months: number; price: number; active: boolean }>(
    admin.from('membership_plans').select('id, name, months, price, active').eq('gym_id', gymId).eq('id', planId).maybeSingle(),
    'Plan not found',
  );
  if (mustBeOnSale && !p.active) throw new HttpError(400, `${p.name} is no longer sold`);
  return { id: p.id, name: p.name, months: p.months, price: p.price };
}

async function loadOffer(admin: SupabaseClient, gymId: string, offerId: string, ctx: { today: string; planId: string; kind: 'new' | 'renew' }) {
  const o = await one<Record<string, unknown>>(admin.from('offers').select('*').eq('gym_id', gymId).eq('id', offerId).maybeSingle(), 'Offer not found');
  const { count } = await admin.from('receipts').select('id', { count: 'exact', head: true }).eq('offer_id', offerId).eq('voided', false);
  const offer: OfferLike = {
    id: o.id as string,
    title: o.title as string,
    type: o.type as OfferLike['type'],
    value: o.value as number,
    plans: o.plans as string[],
    forNew: o.for_new as boolean,
    forRenewals: o.for_renewals as boolean,
    validFrom: o.valid_from as string,
    validTo: o.valid_to as string,
    code: o.code as string,
    maxRedemptions: o.max_redemptions as number | null,
  };
  const check = checkOffer(offer, { ...ctx, redemptions: count ?? 0 });
  if (!check.ok) throw new HttpError(400, `Offer ${offer.code}: ${check.reason}`);
  return offer;
}

async function takePayment(admin: SupabaseClient, gymId: string, today: string, input: TakeInput, receivedBy: string) {
  if (input.mode !== 'renew' && input.mode !== 'balance') throw new HttpError(400, 'Unknown payment type');
  const m = await one<Record<string, unknown>>(admin.from('members').select('*').eq('gym_id', gymId).eq('id', input.memberId).maybeSingle(), 'Member not found');
  // A renewal starts around today or when the running term ends (a month of slack either way).
  const latest = (m.end_on as string) > today ? (m.end_on as string) : today;
  if (input.mode === 'renew') checkStart(input.startOn, addDaysISO(today, -31), addDaysISO(latest, 31));
  const { data: bal } = await admin.from('member_balances').select('carried').eq('member_id', m.id).maybeSingle();
  const carried = bal?.carried ?? 0;
  const current = await loadPlan(admin, gymId, m.plan_id as string, false);
  const planId = input.planId ?? (m.plan_id as string);
  const plan = planId === current.id ? current : await loadPlan(admin, gymId, planId, true);

  const { data: creditRows } =
    input.mode === 'renew' && input.creditIds?.length
      ? await admin.from('member_credits').select('id, kind, value, label').eq('member_id', m.id).is('used_on_receipt', null).in('id', input.creditIds)
      : { data: [] };
  const credits = (creditRows ?? []) as { id: string; kind: 'days' | 'amount' | 'percent'; value: number; label: string }[];
  const credit = creditAdjustments(credits, plan.price);
  const offer = input.mode === 'renew' && input.offerId ? await loadOffer(admin, gymId, input.offerId, { today, planId, kind: 'renew' }) : null;
  const fromOffer = offer ? offerAdjustment(offer, plan.price) : { discounts: [], extraDays: [] };

  const quote = quotePayment({
    mode: input.mode,
    today,
    member: {
      status: memberStatusOn(m.end_on as string, today),
      daysLeft: daysBetweenISO(today, m.end_on as string),
      startOn: m.start_on as string,
      endOn: m.end_on as string,
      price: m.price as number,
      paidAmount: m.paid_amount as number,
      planName: current.name,
      carried,
    },
    plan: input.mode === 'renew' ? plan : undefined,
    startOn: input.startOn,
    amount: Number(input.amount) || 0,
    discounts: [...fromOffer.discounts, ...credit.discounts],
    extraDays: [...fromOffer.extraDays, ...credit.extraDays],
  });
  if (quote.total === 0 && input.mode === 'balance') throw new HttpError(400, 'Nothing to pay');

  return {
    gymId,
    mode: input.mode,
    memberId: m.id,
    expected: { startOn: m.start_on, endOn: m.end_on, price: m.price, paidAmount: m.paid_amount, carried },
    quote,
    method: input.method,
    note: input.note ?? '',
    offerId: offer?.id ?? null,
    creditIds: credits.map((c) => c.id),
    receivedBy,
  };
}

async function uniqueReferralCode(admin: SupabaseClient, gymId: string, m: { firstName: string; lastName: string }) {
  for (let i = 0; i < 8; i++) {
    const code = referralCodeFor(gymId, { id: crypto.randomUUID(), ...m });
    const { count } = await admin.from('members').select('id', { count: 'exact', head: true }).eq('gym_id', gymId).eq('referral_code', code);
    if (!count) return code;
  }
  return `${m.firstName[0] ?? 'M'}${crypto.randomUUID().slice(0, 5)}`.toUpperCase();
}

async function addMember(admin: SupabaseClient, gymId: string, today: string, input: AddInput, receivedBy: string) {
  const firstName = (input.firstName ?? '').trim();
  const lastName = (input.lastName ?? '').trim();
  if (!firstName) throw new HttpError(400, 'Add a first name');
  if ((input.phone ?? '').replace(/\D/g, '').length < 10) throw new HttpError(400, 'Enter a valid phone number');
  if (!ISO.test(input.birthday ?? '')) throw new HttpError(400, 'Add a birthday');
  if (!ISO.test(input.startOn ?? '')) throw new HttpError(400, 'Pick a start date');
  checkStart(input.startOn, addDaysISO(today, -60), addDaysISO(today, 60));
  if (input.gender !== 'M' && input.gender !== 'F') throw new HttpError(400, 'Pick a gender');
  const plan = await loadPlan(admin, gymId, input.planId, true);
  // The referrer and inquiry must belong to this gym (the database checks again).
  if (input.referrerId) await one(admin.from('members').select('id').eq('gym_id', gymId).eq('id', input.referrerId).maybeSingle(), 'Referrer not found');
  if (input.fromInquiryId) await one(admin.from('inquiries').select('id').eq('gym_id', gymId).eq('id', input.fromInquiryId).maybeSingle(), 'Inquiry not found');
  const offer = input.offerId ? await loadOffer(admin, gymId, input.offerId, { today, planId: plan.id, kind: 'new' }) : null;
  const adj = offer ? offerAdjustment(offer, plan.price) : { discounts: [], extraDays: [] };

  // Joining = a first term through the same quote as a renewal (offer discount / bonus days included).
  const quote = quotePayment({
    mode: 'renew',
    today,
    member: { status: 'lapsed', daysLeft: -1, startOn: input.startOn, endOn: input.startOn, price: 0, paidAmount: 0, planName: plan.name, carried: 0 },
    plan,
    startOn: input.startOn,
    amount: Number(input.paid) || 0,
    discounts: adj.discounts,
    extraDays: adj.extraDays,
  });
  quote.lines = quote.lines.map((l) => (l.kind === 'term' ? { ...l, label: `${plan.name} membership (joining)` } : l));

  return {
    gymId,
    mode: 'new',
    newMember: {
      firstName,
      lastName,
      gender: input.gender,
      phone: input.phone.trim(),
      birthday: input.birthday,
      planId: plan.id,
      startOn: input.startOn,
      endOn: addDaysISO(input.startOn, plan.months * 30),
      price: plan.price,
      referralCode: await uniqueReferralCode(admin, gymId, { firstName, lastName }),
    },
    join: { referrerId: input.referrerId ?? null, fromInquiryId: input.fromInquiryId ?? null },
    quote,
    method: input.method,
    note: '',
    offerId: offer?.id ?? null,
    creditIds: [],
    receivedBy,
  };
}

serve(async (req) => {
  const admin = adminClient();
  const user = await requireUser(req, admin);
  const body = (await req.json()) as Body;
  if (!body?.gymId) throw new HttpError(400, 'Missing gym');
  if (!METHODS.includes(body.input?.method)) throw new HttpError(400, 'Pick a payment method');

  const { data: staff } = await admin.from('gym_staff').select('role, gyms!inner(status)').eq('gym_id', body.gymId).eq('user_id', user.id).maybeSingle();
  if (!staff || (staff.gyms as unknown as { status: string }).status !== 'active') throw new HttpError(403, 'You don’t have access to this gym');
  const { data: profile } = await admin.from('profiles').select('full_name').eq('user_id', user.id).maybeSingle();
  const receivedBy = profile?.full_name || 'Front desk';
  const { data: today, error: todayError } = await admin.rpc('gym_today', { p_gym_id: body.gymId });
  if (todayError) throw new HttpError(400, todayError.message);

  const payload =
    body.kind === 'add'
      ? await addMember(admin, body.gymId, today as string, body.input, receivedBy)
      : await takePayment(admin, body.gymId, today as string, body.input, receivedBy);

  const { data, error } = await admin.rpc('apply_payment', { p: payload });
  if (error) throw new HttpError(error.code === '40001' ? 409 : 400, error.message);
  return json(data);
});
