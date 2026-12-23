import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { addDaysISO } from '../lib/dates';

import { getAdminDashboard } from './admin-service';
import { getFeesOverview } from './fees-service';
import { getMemberDetail, listMemberTable } from './members-service';
import { addMember } from './mutations-service';
import { getReceipt, listReceipts, takePayment, voidPayment } from './payments-service';

setSlowNetwork(false);
const gym = 'iron-peak';

async function duesAgree() {
  const [d, f] = await Promise.all([getAdminDashboard(gym), getFeesOverview(gym)]);
  expect(d.attention.overdue.count).toBe(f.duesCount);
  expect(d.pendingAmount).toBe(f.pendingAmount);
}

describe('take payment, receipts and voids', () => {
  it('every historic payment has a numbered receipt', async () => {
    const { rows } = await listReceipts(gym);
    expect(rows.length).toBeGreaterThan(500);
    expect(rows.every((r) => /^IP\/\d\d-\d\d\/\d{4}$/.test(r.number))).toBe(true);
    expect(new Set(rows.map((r) => r.number)).size).toBe(rows.length);
  });

  it('renew adds the plan length, and the plan can switch at renewal', async () => {
    const members = await listMemberTable(gym);
    const m = members.find((x) => x.status === 'expiring' && x.amountDue === 0 && x.planId === 'monthly')!;
    const r = await takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'half_yearly', amount: 7500, method: 'UPI' });
    const after = await getMemberDetail(gym, m.id);
    expect(after?.planId).toBe('half_yearly');
    expect(after?.startOn).toBe(m.endOn);
    expect(after?.endOn).toBe(addDaysISO(m.endOn, 180));
    expect(after?.amountDue).toBe(0);
    expect(r.purpose).toBe('renew');
    expect(r.balanceAfter).toBe(0);
    await duesAgree();
  });

  it('pay balance adds no days; old balance is paid first when renewing', async () => {
    const members = await listMemberTable(gym);
    const partial = members.find((x) => x.status === 'active' && x.amountDue > 0 && x.carried === 0)!;
    const owed = partial.amountDue;
    const r1 = await takePayment(gym, { memberId: partial.id, mode: 'balance', amount: owed, method: 'Cash' });
    const after1 = await getMemberDetail(gym, partial.id);
    expect(after1?.endOn).toBe(partial.endOn);
    expect(after1?.amountDue).toBe(0);
    expect(r1.paid).toBe(owed);

    // A part-paid member renews and pays only a little: the old balance carries and is cleared first.
    const other = (await listMemberTable(gym)).find((x) => x.status === 'active' && x.amountDue > 0 && x.carried === 0 && x.id !== partial.id)!;
    const oldOwed = other.amountDue;
    const r2 = await takePayment(gym, { memberId: other.id, mode: 'renew', planId: 'monthly', amount: oldOwed, method: 'UPI' });
    expect(r2.lines[0]).toMatchObject({ kind: 'balance', amount: oldOwed });
    const after2 = await getMemberDetail(gym, other.id);
    expect(after2?.carried).toBe(0);
    expect(after2?.amountDue).toBe(1500);
    await duesAgree();
  });

  it('a carried balance shows in dues and the dashboard', async () => {
    const other = (await listMemberTable(gym)).find((x) => x.status === 'active' && x.amountDue > 0 && x.carried === 0)!;
    const owed = other.amountDue;
    await takePayment(gym, { memberId: other.id, mode: 'renew', planId: 'monthly', amount: 0, method: 'UPI' });
    const after = await getMemberDetail(gym, other.id);
    expect(after?.carried).toBe(owed);
    expect(after?.amountDue).toBe(owed + 1500);
    const fees = await getFeesOverview(gym);
    expect(fees.dues.find((d) => d.id === other.id)?.amountDue).toBe(owed + 1500);
    await duesAgree();
  });

  it('void restores the term and collections, keeps the number, and only the latest can be voided', async () => {
    const m = (await listMemberTable(gym)).find((x) => x.status === 'expiring' && x.amountDue === 0 && x.carried === 0)!;
    const before = await getAdminDashboard(gym);
    const first = await takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'quarterly', amount: 4000, method: 'UPI' });
    const second = await takePayment(gym, { memberId: m.id, mode: 'renew', planId: 'monthly', amount: 1500, method: 'UPI' });
    expect(Number(second.number.slice(-4))).toBe(Number(first.number.slice(-4)) + 1);
    expect((await getReceipt(gym, first.id))?.canVoid).toBe(false);
    await expect(voidPayment(gym, first.id)).rejects.toThrow('Only the latest');
    await voidPayment(gym, second.id);
    await voidPayment(gym, first.id);
    const after = await getMemberDetail(gym, m.id);
    expect(after?.endOn).toBe(m.endOn);
    expect(after?.planId).toBe(m.planId);
    expect((await getAdminDashboard(gym)).collectedThisMonth).toBe(before.collectedThisMonth);
    const v = await getReceipt(gym, first.id);
    expect(v?.voided).toBe(true);
    expect(v?.number).toBe(first.number);
    await duesAgree();
  });

  it('add member issues a joining receipt; nothing paid means no receipt', async () => {
    const today = (await getAdminDashboard(gym)).today;
    const { id, receiptId } = await addMember(gym, { firstName: 'Rec', lastName: 'Eipt', gender: 'M', phone: '+91 90000 22222', birthday: '1990-01-01', planId: 'monthly', startOn: today, paid: 1000, method: 'UPI' });
    const r = await getReceipt(gym, receiptId!);
    expect(r?.purpose).toBe('new');
    expect(r?.total).toBe(1500);
    expect(r?.balanceAfter).toBe(500);
    expect((await getMemberDetail(gym, id))?.amountDue).toBe(500);
    const none = await addMember(gym, { firstName: 'No', lastName: 'Pay', gender: 'F', phone: '+91 90000 33333', birthday: '1990-01-01', planId: 'monthly', startOn: today, paid: 0, method: 'UPI' });
    expect(none.receiptId).toBeNull();
    await duesAgree();
  });
});
