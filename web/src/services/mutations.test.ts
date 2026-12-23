import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { getAdminDashboard } from './admin-service';
import { getMemberAttendance } from './attendance-service';
import { getRenewals } from './engagement-service';
import { getFeesOverview } from './fees-service';
import { getMemberDetail, listMemberTable } from './members-service';
import { addMember, checkInMember, getCheckInData } from './mutations-service';
import { takePayment } from './payments-service';
import { addDaysISO } from '../lib/dates';

setSlowNetwork(false);
const gym = 'pulse';

describe('writes show up in every total', () => {
  it('addMember: part-paid new member', async () => {
    const [d0, f0, m0] = await Promise.all([getAdminDashboard(gym), getFeesOverview(gym), listMemberTable(gym)]);
    const today = d0.today;
    const { id } = await addMember(gym, {
      firstName: 'Test', lastName: 'Member', gender: 'F', phone: '+91 90000 11111', birthday: '1995-05-05',
      planId: 'quarterly', startOn: today, paid: 1000, method: 'Cash',
    });
    const [d1, f1, m1] = await Promise.all([getAdminDashboard(gym), getFeesOverview(gym), listMemberTable(gym)]);
    expect(m1).toHaveLength(m0.length + 1);
    expect(d1.activeMembers).toBe(d0.activeMembers + 1);
    expect(d1.joinedThisMonth).toBe(d0.joinedThisMonth + 1);
    expect(d1.collectedThisMonth).toBe(d0.collectedThisMonth + 1000);
    expect(f1.duesCount).toBe(f0.duesCount + 1);
    expect(f1.pendingAmount).toBe(f0.pendingAmount + 3000);
    expect(d1.attention.overdue.count).toBe(f1.duesCount);
    const detail = await getMemberDetail(gym, id);
    expect(detail?.endOn).toBe(addDaysISO(today, 90));
    expect(detail?.amountDue).toBe(3000);
    expect(detail?.payments).toHaveLength(1);
  });

  it('takePayment renew: running term continues, ended term restarts today', async () => {
    const { rows } = await getRenewals(gym);
    const running = rows.find((m) => m.daysLeft >= 1 && m.daysLeft <= 7 && m.amountDue === 0)!;
    const before = await getAdminDashboard(gym);
    const r = await takePayment(gym, { memberId: running.id, mode: 'renew', planId: 'monthly', amount: 1500, method: 'UPI' });
    const term = r.lines.find((l) => l.kind === 'term')!;
    expect(term.period?.startOn).toBe(running.endOn);
    const after = await getAdminDashboard(gym);
    expect(after.attention.renewalsThisWeek.count).toBe(before.attention.renewalsThisWeek.count - 1);
    expect(after.collectedThisMonth).toBe(before.collectedThisMonth + 1500);

    const ended = rows.find((m) => m.daysLeft < 0)!;
    await takePayment(gym, { memberId: ended.id, mode: 'renew', planId: 'monthly', amount: 0, method: 'Cash' });
    const detail = await getMemberDetail(gym, ended.id);
    expect(detail?.status).toBe('active');
    expect(detail?.startOn).toBe(before.today);
    await expect(takePayment(gym, { memberId: 'nope', mode: 'renew', amount: 0, method: 'UPI' })).rejects.toThrow('Member not found');
  });

  it('checkInMember: counts everywhere, ignores a repeat inside the cooldown', async () => {
    const data = await getCheckInData(gym);
    const who = data.members.find((m) => m.checkedInHour === null)!;
    const d0 = await getAdminDashboard(gym);
    const a0 = await getMemberAttendance(gym, who.id);
    const res = await checkInMember(gym, who.id);
    expect(res.ok).toBe(true);
    const d1 = await getAdminDashboard(gym);
    const a1 = await getMemberAttendance(gym, who.id);
    expect(d1.todaysCheckIns).toBe(d0.todaysCheckIns + 1);
    expect(a1?.member.visits30).toBe((a0?.member.visits30 ?? 0) + 1);
    expect(a1?.visits90).toBe((a0?.visits90 ?? 0) + 1);
    expect(a1?.member.daysSinceVisit).toBe(0);
    const again = await checkInMember(gym, who.id);
    expect(again.ok).toBe(false);
    expect((await getAdminDashboard(gym)).todaysCheckIns).toBe(d1.todaysCheckIns);
    const after = await getCheckInData(gym);
    expect(after.total).toBe(data.total + 1);
    expect(after.recent[0].source === 'desk' || after.recent.some((r) => r.source === 'desk')).toBe(true);
    expect(after.members.find((m) => m.id === who.id)?.checkedInHour).not.toBeNull();
  });
});
