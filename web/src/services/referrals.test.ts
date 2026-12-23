import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { addDaysISO } from '../lib/dates';

import { getAdminDashboard } from './admin-service';
import { submitLead } from './lead-form-service';
import { createInquiry, getInquiry } from './leads-service';
import { getMemberDetail, listMemberTable } from './members-service';
import { addMember } from './mutations-service';
import { getMemberPaymentContext, takePayment } from './payments-service';
import { getMemberReferrals, getReferrals, resolveReferralCode, rewardReferral } from './referrals-service';

setSlowNetwork(false);
const gym = 'pulse';

describe('referral program', () => {
  it('seeds referrals from referral inquiries and recent joiners', async () => {
    const d = await getReferrals(gym);
    expect(d.rows.length).toBeGreaterThan(0);
    expect(d.rows.some((r) => r.status === 'ready')).toBe(true);
    expect((await getAdminDashboard(gym)).referralsToReward).toBe(d.rows.filter((r) => r.status === 'ready').length);
  });

  it('lead → joined → ready → rewarded with days added to a running term', async () => {
    const members = await listMemberTable(gym);
    const referrer = members.find((m) => m.status === 'active' && m.daysLeft > 20)!;
    const { id: inquiryId } = await createInquiry(gym, { name: 'Friend One', phone: '+91 90000 44444', source: 'Referral', interest: 'Strength', followUpOn: '2099-01-01', referrerId: referrer.id });
    let ref = (await getReferrals(gym)).rows.find((r) => r.inquiryId === inquiryId)!;
    expect(ref.status).toBe('lead');
    expect((await getInquiry(gym, inquiryId)).item?.referrer?.memberId).toBe(referrer.id);

    const today = (await getAdminDashboard(gym)).today;
    const { id: memberId } = await addMember(gym, { firstName: 'Friend', lastName: 'One', gender: 'M', phone: '+91 90000 44444', birthday: '1995-02-02', planId: 'monthly', startOn: today, paid: 0, method: 'UPI', fromInquiryId: inquiryId });
    ref = (await getReferrals(gym)).rows.find((r) => r.id === ref.id)!;
    expect(ref.status).toBe('joined');
    expect(ref.memberId).toBe(memberId);
    expect((await getInquiry(gym, inquiryId)).item?.status).toBe('converted');

    await takePayment(gym, { memberId, mode: 'balance', amount: 1500, method: 'UPI' });
    ref = (await getReferrals(gym)).rows.find((r) => r.id === ref.id)!;
    expect(ref.status).toBe('ready');

    await rewardReferral(gym, { referralId: ref.id, choice: { type: 'days', days: 30 } });
    expect((await getMemberDetail(gym, referrer.id))?.endOn).toBe(addDaysISO(referrer.endOn, 30));
    await expect(rewardReferral(gym, { referralId: ref.id, choice: { type: 'days', days: 30 } })).rejects.toThrow('already closed');
    expect((await getReferrals(gym)).lastReward).toEqual({ type: 'days', days: 30 });
  });

  it('a lapsed referrer gets a credit that applies on renewal; ₹ credit reduces the price', async () => {
    const members = await listMemberTable(gym);
    const lapsed = members.find((m) => m.status === 'lapsed')!;
    const ready = (await getReferrals(gym)).rows.find((r) => r.status === 'ready')!;
    // Re-point a ready referral at the lapsed member through a fresh one for clarity.
    const today = (await getAdminDashboard(gym)).today;
    const { id: friend } = await addMember(gym, { firstName: 'Friend', lastName: 'Two', gender: 'F', phone: '+91 90000 55555', birthday: '1995-02-02', planId: 'monthly', startOn: today, paid: 1500, method: 'UPI', referrerId: lapsed.id });
    const ref = (await getReferrals(gym)).rows.find((r) => r.memberId === friend)!;
    expect(ref.status).toBe('ready');
    await rewardReferral(gym, { referralId: ref.id, choice: { type: 'days', days: 15 } });
    const info = await getMemberReferrals(gym, lapsed.id);
    expect(info?.credits).toHaveLength(1);
    const ctx = await getMemberPaymentContext(gym, lapsed.id);
    expect(ctx?.credits).toHaveLength(1);
    const receipt = await takePayment(gym, { memberId: lapsed.id, mode: 'renew', planId: 'monthly', amount: 1500, method: 'UPI', creditIds: ctx!.credits.map((c) => c.id) });
    expect(receipt.lines.some((l) => l.days === 15)).toBe(true);
    const after = await getMemberDetail(gym, lapsed.id);
    expect(after?.endOn).toBe(addDaysISO(today, 45));
    expect((await getMemberReferrals(gym, lapsed.id))?.credits).toHaveLength(0);

    await rewardReferral(gym, { referralId: ready.id, choice: { type: 'amount', amount: 500 } });
    const ctx2 = await getMemberPaymentContext(gym, ready.referrerId);
    const amountCredit = ctx2!.credits.find((c) => c.kind === 'amount');
    expect(amountCredit?.value).toBe(500);
    const r2 = await takePayment(gym, { memberId: ready.referrerId, mode: 'renew', planId: 'monthly', amount: 1000, method: 'UPI', creditIds: [amountCredit!.id] });
    expect(r2.total - (r2.lines.find((l) => l.kind === 'balance')?.amount ?? 0)).toBe(1000);
  });

  it('a lead-form link with ?ref= attaches the referrer', async () => {
    const m = (await listMemberTable(gym)).find((x) => x.status === 'active')!;
    const info = await getMemberReferrals(gym, m.id);
    expect(await resolveReferralCode(gym, info!.code)).toBe(m.firstName);
    const { id } = await submitLead(gym, { name: 'Form Friend', phone: '+91 90000 66666', channel: 'whatsapp', refCode: info!.code, values: {} });
    const { item } = await getInquiry(gym, `lf-${id}`);
    expect(item?.referrer?.memberId).toBe(m.id);
    expect(item?.source).toBe('Referral');
    expect(await resolveReferralCode(gym, 'ZZZZ')).toBeNull();
  });
});
