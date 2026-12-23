import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { addDaysISO } from '../lib/dates';

import { getAdminDashboard } from './admin-service';
import { listMemberTable, getMemberDetail } from './members-service';
import { addMember } from './mutations-service';
import { getOffer, getOfferAudience, listOffers, markOfferSent, saveOffer } from './offers-service';
import { getReceipt, takePayment } from './payments-service';

setSlowNetwork(false);
const gym = 'iron-peak';

describe('offers', () => {
  it('seeds active, scheduled and ended offers', async () => {
    const { rows } = await listOffers(gym);
    expect(rows.map((o) => o.state).sort()).toEqual(['active', 'active', 'ended', 'scheduled']);
  });

  it('validates codes and dates', async () => {
    const today = (await getAdminDashboard(gym)).today;
    const base = { title: 'Test', type: 'percent' as const, value: 10, plans: [], forNew: true, forRenewals: true, validFrom: today, validTo: addDaysISO(today, 10), maxRedemptions: null, message: 'Hi {name}' };
    await expect(saveOffer(gym, { ...base, code: 'NEWYEAR20' })).rejects.toThrow('already used');
    await expect(saveOffer(gym, { ...base, code: 'NEWCODE', validTo: addDaysISO(today, -1) })).rejects.toThrow('before the start');
    const { id } = await saveOffer(gym, { ...base, code: 'newcode' });
    expect((await getOffer(gym, id))?.offer.code).toBe('NEWCODE');
  });

  it('audiences and sends are tracked per person', async () => {
    const people = await getOfferAudience(gym, 'of1', 'expiring');
    expect(people.length).toBeGreaterThan(0);
    await markOfferSent(gym, { offerId: 'of1', kind: 'member', id: people[0].id });
    await markOfferSent(gym, { offerId: 'of1', kind: 'member', id: people[0].id });
    expect((await getOfferAudience(gym, 'of1', 'expiring'))[0].sentOn).not.toBeNull();
    expect((await getOffer(gym, 'of1'))?.offer.sent).toBe(1);
    expect((await getOfferAudience(gym, 'of1', 'inquiries')).every((p) => p.kind === 'inquiry')).toBe(true);
  });

  it('redeeming on a renewal discounts the receipt and counts toward the offer', async () => {
    const m = (await listMemberTable(gym)).find((x) => x.status === 'expiring' && x.amountDue === 0 && x.carried === 0)!;
    const r = await takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'quarterly', amount: 3200, method: 'UPI', offerId: 'of1' });
    expect(r.total).toBe(3200);
    expect(r.lines.some((l) => l.label.startsWith('Offer NEWYEAR20') && l.amount === -800)).toBe(true);
    expect((await getReceipt(gym, r.id))?.offerId).toBe('of1');
    const o = (await getOffer(gym, 'of1'))!.offer;
    expect(o.redeemed).toBe(1);
    expect(o.revenue).toBe(3200);
    // Plan not covered by the offer, and an offer that has ended, are refused.
    await expect(takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'monthly', amount: 0, method: 'UPI', offerId: 'of1' })).rejects.toThrow('Not for this plan');
    await expect(takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'annual', amount: 0, method: 'UPI', offerId: 'of4' })).rejects.toThrow('ended');
  });

  it('bonus-day offers add days; joining offers apply to new members', async () => {
    const m = (await listMemberTable(gym)).find((x) => x.status === 'expiring' && x.amountDue === 0 && x.carried === 0)!;
    await takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'monthly', amount: 1500, method: 'UPI', offerId: 'of2' });
    expect((await getMemberDetail(gym, m.id))?.endOn).toBe(addDaysISO(m.endOn, 45));

    const today = (await getAdminDashboard(gym)).today;
    const { id: joinId } = await saveOffer(gym, { title: 'Join now', type: 'joining', value: 500, plans: [], forNew: true, forRenewals: false, validFrom: today, validTo: addDaysISO(today, 5), code: 'JOINNOW', maxRedemptions: 1, message: 'x' });
    const a = await addMember(gym, { firstName: 'Off', lastName: 'Er', gender: 'F', phone: '+91 91111 22222', birthday: '1999-09-09', planId: 'monthly', startOn: today, paid: 1000, method: 'Cash', offerId: joinId });
    const detail = await getMemberDetail(gym, a.id);
    expect(detail?.price).toBe(1000);
    expect(detail?.amountDue).toBe(0);
    expect((await getOffer(gym, joinId))?.offer.state).toBe('used-up');
    await expect(addMember(gym, { firstName: 'Two', lastName: 'Er', gender: 'F', phone: '+91 91111 33333', birthday: '1999-09-09', planId: 'monthly', startOn: today, paid: 0, method: 'Cash', offerId: joinId })).rejects.toThrow('All uses taken');
  });
});
