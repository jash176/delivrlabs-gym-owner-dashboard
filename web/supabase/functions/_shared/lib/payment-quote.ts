// GENERATED from web/src/lib/payment-quote.ts by `npm run functions:sync`. Do not edit here.
/**
 * Pure maths for "Take payment". The drawer uses it for its live preview and the
 * service uses it to write, so what the owner sees is exactly what gets saved.
 *
 * Money rules:
 * - A member's outstanding = carried balance (from earlier terms) + unpaid part of the current term.
 * - Renewing moves the current term's unpaid part into the carried balance, then starts a new term.
 * - Money collected pays the carried balance first, then the (new or current) term.
 * - Members lapsed for 30+ days have their old unpaid term written off, matching the rest of the app.
 */
import type { MemberStatus } from './types.ts';

import { addDaysISO } from './dates.ts';

export type PaymentMode = 'renew' | 'balance';

export type QuoteMember = {
  status: MemberStatus;
  daysLeft: number;
  startOn: string;
  endOn: string;
  price: number;
  paidAmount: number;
  planName: string;
  /** Owed from earlier terms. */
  carried: number;
};

export type QuotePlan = { id: string; name: string; months: number; price: number };

export type QuoteLine = {
  kind: 'balance' | 'term' | 'term-balance' | 'discount' | 'credit' | 'product';
  label: string;
  /** Positive = charge, negative = discount or credit. */
  amount: number;
  period?: { startOn: string; endOn: string };
  /** Extra days given (offers, referral credit). */
  days?: number;
};

export type QuoteInput = {
  mode: PaymentMode;
  today: string;
  member: QuoteMember;
  /** Required for renew. */
  plan?: QuotePlan;
  /** Renew only; defaults to the day the current term ends, or today if it already ended. */
  startOn?: string;
  /** ₹ off the new term (offers, referral credit), already resolved by the caller. */
  discounts?: { label: string; amount: number; kind: 'discount' | 'credit' }[];
  /** Free days added on top of the plan (offers, referral credit). */
  extraDays?: { label: string; days: number; kind: 'discount' | 'credit' }[];
  amount: number;
};

export type Quote = {
  lines: QuoteLine[];
  total: number;
  /** What can be collected right now (no overpayment). */
  maxAmount: number;
  paid: number;
  balanceAfter: number;
  carriedBefore: number;
  /** Portion of `paid` that clears the carried balance. */
  toCarried: number;
  /** Portion of `paid` that goes to the (new or current) term. */
  toTerm: number;
  /** Renew only: the new term. */
  term?: { startOn: string; endOn: string; days: number; price: number; planId: string; planName: string };
};

const unpaidOnTerm = (m: QuoteMember) => (m.status === 'lapsed' ? 0 : Math.max(0, m.price - m.paidAmount));

/** Where a renewal starts: right after a running term, otherwise today. */
export const renewalStart = (m: Pick<QuoteMember, 'daysLeft' | 'endOn'>, today: string) => (m.daysLeft > 0 ? m.endOn : today);

export function quotePayment(input: QuoteInput): Quote {
  const { member: m, mode } = input;
  const lines: QuoteLine[] = [];
  let total: number;
  let carriedBefore: number;
  let term: Quote['term'];

  if (mode === 'renew') {
    if (!input.plan) throw new Error('A plan is required to renew');
    carriedBefore = m.carried + unpaidOnTerm(m);
    if (carriedBefore > 0) lines.push({ kind: 'balance', label: 'Previous balance', amount: carriedBefore });
    const startOn = input.startOn || renewalStart(m, input.today);
    const bonusDays = (input.extraDays ?? []).reduce((s, d) => s + Math.max(0, d.days), 0);
    const days = input.plan.months * 30 + bonusDays;
    const endOn = addDaysISO(startOn, days);
    lines.push({ kind: 'term', label: `${input.plan.name} membership`, amount: input.plan.price, period: { startOn, endOn: addDaysISO(startOn, input.plan.months * 30) } });
    let discount = 0;
    for (const d of input.discounts ?? []) {
      const amt = Math.min(Math.max(0, d.amount), input.plan.price - discount);
      if (amt <= 0) continue;
      discount += amt;
      lines.push({ kind: d.kind, label: d.label, amount: -amt });
    }
    for (const d of input.extraDays ?? []) if (d.days > 0) lines.push({ kind: d.kind, label: d.label, amount: 0, days: d.days });
    const price = input.plan.price - discount;
    total = carriedBefore + price;
    term = { startOn, endOn, days, price, planId: input.plan.id, planName: input.plan.name };
  } else {
    carriedBefore = m.carried;
    if (carriedBefore > 0) lines.push({ kind: 'balance', label: 'Previous balance', amount: carriedBefore });
    const owed = unpaidOnTerm(m);
    if (owed > 0) lines.push({ kind: 'term-balance', label: `Balance on ${m.planName} term`, amount: owed, period: { startOn: m.startOn, endOn: m.endOn } });
    total = carriedBefore + owed;
  }

  const paid = Math.min(Math.max(0, Math.round(input.amount || 0)), total);
  const toCarried = Math.min(carriedBefore, paid);
  return { lines, total, maxAmount: total, paid, balanceAfter: total - paid, carriedBefore, toCarried, toTerm: paid - toCarried, term };
}

/** Indian financial year label for a date: 2026-12-23 → "26-27"; 2027-03-31 → "26-27". */
export function financialYear(iso: string): string {
  const [y, mo] = iso.split('-').map(Number);
  const start = mo >= 4 ? y : y - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** A reward or offer credit a member can use on a renewal. */
export type CreditLike = { kind: 'days' | 'amount' | 'percent'; value: number; label: string };

/** Turns credits into quote discounts and bonus days (renewals only). */
export function creditAdjustments(credits: CreditLike[], planPrice: number) {
  const discounts: { label: string; amount: number; kind: 'credit' }[] = [];
  const extraDays: { label: string; days: number; kind: 'credit' }[] = [];
  for (const c of credits) {
    if (c.kind === 'days') extraDays.push({ label: c.label, days: c.value, kind: 'credit' });
    else if (c.kind === 'amount') discounts.push({ label: c.label, amount: c.value, kind: 'credit' });
    else discounts.push({ label: `${c.label} · ${c.value}% off`, amount: Math.round((planPrice * c.value) / 100), kind: 'credit' });
  }
  return { discounts, extraDays };
}
