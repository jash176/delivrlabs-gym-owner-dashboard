import { describe, expect, it } from 'vitest';

import { checkOffer, fillTemplate, offerAdjustment, offerState, suggestCode, type OfferLike } from './offers';

const base: OfferLike = { id: 'o1', title: 'New Year', type: 'percent', value: 20, plans: ['quarterly', 'annual'], forNew: true, forRenewals: true, validFrom: '2026-12-20', validTo: '2027-01-10', code: 'NEWYEAR', maxRedemptions: 2 };

describe('offers', () => {
  it('state follows dates and the redemption limit', () => {
    expect(offerState(base, '2026-12-19', 0)).toBe('scheduled');
    expect(offerState(base, '2026-12-23', 0)).toBe('active');
    expect(offerState(base, '2026-12-23', 2)).toBe('used-up');
    expect(offerState(base, '2027-01-11', 0)).toBe('ended');
  });

  it('checks plan, payment kind and joining-only offers', () => {
    const ctx = { today: '2026-12-23', kind: 'renew' as const, redemptions: 0 };
    expect(checkOffer(base, { ...ctx, planId: 'quarterly' }).ok).toBe(true);
    expect(checkOffer(base, { ...ctx, planId: 'monthly' })).toEqual({ ok: false, reason: 'Not for this plan' });
    expect(checkOffer({ ...base, forRenewals: false }, { ...ctx, planId: 'annual' })).toEqual({ ok: false, reason: 'Only for new members' });
    expect(checkOffer({ ...base, type: 'joining', plans: [] }, { ...ctx, planId: 'annual' }).ok).toBe(false);
    expect(checkOffer({ ...base, type: 'joining', plans: [] }, { ...ctx, kind: 'new', planId: 'annual' }).ok).toBe(true);
  });

  it('turns offers into discounts or bonus days', () => {
    expect(offerAdjustment(base, 4000).discounts[0].amount).toBe(800);
    expect(offerAdjustment({ ...base, type: 'amount', value: 500 }, 4000).discounts[0].amount).toBe(500);
    expect(offerAdjustment({ ...base, type: 'days', value: 15 }, 4000).extraDays[0].days).toBe(15);
  });

  it('fills message placeholders and suggests codes', () => {
    expect(fillTemplate('Hi {name}, {offer} with {code}', { name: 'Riya', offer: '20% off', code: 'NY', validTill: '', gym: '' })).toBe('Hi Riya, 20% off with NY');
    expect(suggestCode('New Year 20% off')).toBe('NEWYEAR20');
  });
});
