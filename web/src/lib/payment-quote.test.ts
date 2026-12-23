import { describe, expect, it } from 'vitest';

import { addDaysISO } from './dates';
import { financialYear, quotePayment, type QuoteMember } from './payment-quote';

const today = '2026-12-23';
const monthly = { id: 'monthly', name: 'Monthly', months: 1, price: 1500 };
const half = { id: 'half_yearly', name: 'Half-yearly', months: 6, price: 7500 };
const member = (p: Partial<QuoteMember> = {}): QuoteMember => ({
  status: 'active', daysLeft: 10, startOn: '2026-12-03', endOn: addDaysISO(today, 10), price: 1500, paidAmount: 1500, planName: 'Monthly', carried: 0, ...p,
});

describe('quotePayment', () => {
  it('renewing a running term starts when it ends and adds the plan length', () => {
    const q = quotePayment({ mode: 'renew', today, member: member(), plan: monthly, amount: 1500 });
    expect(q.term?.startOn).toBe(addDaysISO(today, 10));
    expect(q.term?.days).toBe(30);
    expect(q.total).toBe(1500);
    expect(q.balanceAfter).toBe(0);
  });

  it('renewing an ended term starts today; plan can switch', () => {
    const q = quotePayment({ mode: 'renew', today, member: member({ status: 'overdue', daysLeft: -5 }), plan: half, amount: 7500 });
    expect(q.term?.startOn).toBe(today);
    expect(q.term?.endOn).toBe(addDaysISO(today, 180));
    expect(q.term?.planId).toBe('half_yearly');
  });

  it('carries the unpaid part of the old term and clears it first', () => {
    const q = quotePayment({ mode: 'renew', today, member: member({ paidAmount: 750, carried: 250 }), plan: monthly, amount: 1500 });
    expect(q.carriedBefore).toBe(1000);
    expect(q.total).toBe(2500);
    expect(q.toCarried).toBe(1000);
    expect(q.toTerm).toBe(500);
    expect(q.balanceAfter).toBe(1000);
    expect(q.lines.map((l) => l.kind)).toEqual(['balance', 'term']);
  });

  it('lapsed members do not carry the written-off term', () => {
    const q = quotePayment({ mode: 'renew', today, member: member({ status: 'lapsed', daysLeft: -90, paidAmount: 0 }), plan: monthly, amount: 0 });
    expect(q.carriedBefore).toBe(0);
  });

  it('paying the balance adds no days and caps at what is owed', () => {
    const q = quotePayment({ mode: 'balance', today, member: member({ paidAmount: 1000, carried: 300 }), amount: 99999 });
    expect(q.term).toBeUndefined();
    expect(q.total).toBe(800);
    expect(q.paid).toBe(800);
    expect(q.toCarried).toBe(300);
    expect(q.toTerm).toBe(500);
  });

  it('applies discounts and bonus days to the new term', () => {
    const q = quotePayment({
      mode: 'renew', today, member: member(), plan: monthly, amount: 0,
      discounts: [{ label: 'Offer NEWYEAR', amount: 300, kind: 'discount' }],
      extraDays: [{ label: 'Referral reward', days: 15, kind: 'credit' }],
    });
    expect(q.term?.price).toBe(1200);
    expect(q.term?.days).toBe(45);
    expect(q.total).toBe(1200);
  });

  it('financial year runs April to March', () => {
    expect(financialYear('2026-12-23')).toBe('26-27');
    expect(financialYear('2027-03-31')).toBe('26-27');
    expect(financialYear('2027-04-01')).toBe('27-28');
  });
});
