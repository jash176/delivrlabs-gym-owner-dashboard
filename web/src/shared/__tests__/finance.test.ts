import { describe, expect, it } from 'vitest';

import { arr, collectedInMonth, monthlyValue, mrr, percentChange } from '@shared/lib/finance';
import { formatCurrency, formatCurrencyCompact, parseISODate, relativeDays, toISODate } from '@shared/lib/format';

const IN = { locale: 'en-IN', currency: 'INR' };

describe('finance', () => {
  it('monthly value is price / months', () => {
    expect(monthlyValue({ price: 4000, months: 3 })).toBeCloseTo(1333.33, 2);
    expect(monthlyValue({ price: 1500, months: 0 })).toBe(0);
  });

  it('MRR sums price/months over active terms; ARR = MRR × 12', () => {
    const terms = [
      { price: 1500, months: 1 },
      { price: 4000, months: 3 },
      { price: 7500, months: 6 },
      { price: 15000, months: 12 },
    ];
    expect(mrr(terms)).toBe(Math.round(1500 + 4000 / 3 + 1250 + 1250));
    expect(arr(terms)).toBe(mrr(terms) * 12);
    expect(mrr([])).toBe(0);
  });

  it('cash collected is per calendar month', () => {
    const p = [
      { amount: 1500, paidOn: '2026-11-30' },
      { amount: 4000, paidOn: '2026-12-01' },
      { amount: 7500, paidOn: '2026-12-23' },
    ];
    expect(collectedInMonth(p, 2026, 11)).toBe(11500);
    expect(collectedInMonth(p, 2026, 10)).toBe(1500);
  });

  it('percent change is null without a baseline', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(80, 100)).toBe(-20);
    expect(percentChange(5, 0)).toBeNull();
  });
});

describe('money formatting', () => {
  it('full amounts use Indian grouping', () => {
    expect(formatCurrency(123456, IN)).toBe('₹1,23,456');
  });

  it('compact amounts use lakh/crore at 3 significant figures', () => {
    expect(formatCurrencyCompact(197_000, IN)).toBe('₹1.97L');
    expect(formatCurrencyCompact(2_360_000, IN)).toBe('₹23.6L');
    expect(formatCurrencyCompact(412_000, IN)).toBe('₹4.12L');
    expect(formatCurrencyCompact(41_200, IN)).toBe('₹41.2K');
    expect(formatCurrencyCompact(12_300_000, IN)).toBe('₹1.23Cr');
    expect(formatCurrencyCompact(950, IN)).toBe('₹950');
    expect(formatCurrencyCompact(-197_000, IN)).toBe('-₹1.97L');
  });

  it('non-Indian locales use K/M', () => {
    expect(formatCurrencyCompact(2_500_000, { locale: 'en-US', currency: 'USD' })).toBe('$2.5M');
  });

  it('dates parse as local days', () => {
    expect(toISODate(parseISODate('2026-12-23'))).toBe('2026-12-23');
    expect(relativeDays(0)).toBe('today');
    expect(relativeDays(3)).toBe('in 3 days');
  });
});
