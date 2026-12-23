/** Mirrors mobile `src/lib/finance.ts` — keep behaviour identical. */
/** Finance maths shared by every revenue number in the app. */

export type PricedTerm = { price: number; months: number };

/** A subscription's value normalised to one month (price / months). */
export function monthlyValue(term: PricedTerm): number {
  return term.months > 0 ? term.price / term.months : 0;
}

/** Monthly recurring revenue from the currently active subscriptions. */
export function mrr(activeTerms: readonly PricedTerm[]): number {
  return Math.round(activeTerms.reduce((sum, t) => sum + monthlyValue(t), 0));
}

/** Annual run-rate: MRR × 12. */
export function arr(activeTerms: readonly PricedTerm[]): number {
  return mrr(activeTerms) * 12;
}

export type Payment = { amount: number; paidOn: string /* YYYY-MM-DD */ };

/** Cash actually collected in a calendar month (kept separate from MRR). */
export function collectedInMonth(payments: readonly Payment[], year: number, month0: number): number {
  const prefix = `${year}-${String(month0 + 1).padStart(2, '0')}`;
  return payments.reduce((sum, p) => (p.paidOn.startsWith(prefix) ? sum + p.amount : sum), 0);
}

/** Percentage change, rounded; null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
