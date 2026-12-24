// GENERATED from web/src/lib/offers.ts by `npm run functions:sync`. Do not edit here.
/**
 * Pure offer rules shared by the service (when saving a payment) and the UI (previews,
 * which offers to list). One place decides whether an offer applies and what it's worth.
 */
export type OfferType = 'percent' | 'amount' | 'days' | 'joining';

export type OfferLike = {
  id: string;
  title: string;
  type: OfferType;
  value: number;
  /** Plan ids it applies to; empty = every plan. */
  plans: string[];
  forNew: boolean;
  forRenewals: boolean;
  validFrom: string;
  validTo: string;
  code: string;
  maxRedemptions: number | null;
};

export type OfferState = 'scheduled' | 'active' | 'ended' | 'used-up';

export function offerState(o: OfferLike, today: string, redemptions: number): OfferState {
  if (today < o.validFrom) return 'scheduled';
  if (today > o.validTo) return 'ended';
  if (o.maxRedemptions !== null && redemptions >= o.maxRedemptions) return 'used-up';
  return 'active';
}

export type OfferCheck = { ok: true } | { ok: false; reason: string };

/** Can this offer be used now, on this plan, for this kind of payment? */
export function checkOffer(o: OfferLike, ctx: { today: string; planId: string; kind: 'new' | 'renew'; redemptions: number }): OfferCheck {
  const state = offerState(o, ctx.today, ctx.redemptions);
  if (state === 'scheduled') return { ok: false, reason: `Starts ${o.validFrom}` };
  if (state === 'ended') return { ok: false, reason: 'Offer has ended' };
  if (state === 'used-up') return { ok: false, reason: 'All uses taken' };
  if (ctx.kind === 'new' && !o.forNew) return { ok: false, reason: 'Only for renewals' };
  if (ctx.kind === 'renew' && !o.forRenewals) return { ok: false, reason: 'Only for new members' };
  if (o.type === 'joining' && ctx.kind !== 'new') return { ok: false, reason: 'Only for new members' };
  if (o.plans.length && !o.plans.includes(ctx.planId)) return { ok: false, reason: 'Not for this plan' };
  return { ok: true };
}

/** What the offer is worth on a plan, as quote discounts / bonus days. */
export function offerAdjustment(o: OfferLike, planPrice: number) {
  const label = `Offer ${o.code}`;
  if (o.type === 'days') return { discounts: [], extraDays: [{ label, days: o.value, kind: 'discount' as const }] };
  const amount = o.type === 'percent' ? Math.round((planPrice * o.value) / 100) : o.value;
  return { discounts: [{ label: o.type === 'percent' ? `${label} · ${o.value}% off` : label, amount, kind: 'discount' as const }], extraDays: [] };
}

/** Short value text: "20% off", "₹500 off", "+15 days", "Joining fee waived (₹500)". */
export function offerValueText(o: Pick<OfferLike, 'type' | 'value'>, money: (n: number) => string): string {
  if (o.type === 'percent') return `${o.value}% off`;
  if (o.type === 'amount') return `${money(o.value)} off`;
  if (o.type === 'days') return `+${o.value} free days`;
  return `${money(o.value)} off joining`;
}

/** Fill {name}, {offer}, {code}, {validTill}, {gym} in a WhatsApp template. */
export function fillTemplate(template: string, vars: Record<'name' | 'offer' | 'code' | 'validTill' | 'gym', string>): string {
  return template.replace(/\{(name|offer|code|validTill|gym)\}/g, (_, k: keyof typeof vars) => vars[k]);
}

/** Suggest a code from a title: "New Year 20% off" → "NEWYEAR20". */
export function suggestCode(title: string): string {
  const words = title.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const letters = words.filter((w) => !/^(OFF|THE|AND|FOR|ON|A)$/.test(w)).join('');
  return letters.slice(0, 10) || 'OFFER';
}
