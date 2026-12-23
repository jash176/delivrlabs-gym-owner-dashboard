import { describe, expect, it } from 'vitest';

import { GYM_IDS } from '@shared/config/gyms';
import { activeMembers, membersWithDues, renewalsWithin } from '@shared/services/derive';
import { getDb } from '@shared/services/mock/db';
import { setSlowNetwork } from '@shared/services/network';
import { listMembers } from '@shared/services/owner-service';

import { getAdminDashboard, getMemberIndex } from './admin-service';
import { getAttendanceOverview, getMemberAttendance } from './attendance-service';
import { getBirthdays, getReminders, getRenewals } from './engagement-service';
import { getFeesOverview } from './fees-service';
import { getEvent, getEvents, getInquiries, getInquiry } from './leads-service';
import { getMemberDetail, listMemberTable } from './members-service';

setSlowNetwork(false);

describe.each(GYM_IDS)('dashboard totals agree with list views (%s)', (gymId) => {
  it('active, dues, renewals, MRR', async () => {
    const d = await getAdminDashboard(gymId);
    const db = getDb(gymId);
    expect(d.activeMembers).toBe((await listMembers(gymId, 'active')).length);
    expect(d.activeMembers).toBe(activeMembers(db).length);
    expect(d.attention.overdue.count).toBe((await listMembers(gymId, 'dues')).length);
    expect(d.attention.overdue.count).toBe(membersWithDues(db).length);
    expect(d.pendingAmount).toBe(d.attention.overdue.amount);
    expect(d.attention.renewalsThisWeek.count).toBe(renewalsWithin(db, 7).length);
    expect(d.renewalsTop.length).toBe(Math.min(5, d.attention.renewalsThisWeek.count));
    expect(d.arr).toBe(d.mrr * 12);
    expect(db.members).toHaveLength(180);
    expect((await getMemberIndex(gymId)).length).toBe(180);
  }, 10_000);
});

describe.each(GYM_IDS)('phase 3 pages agree with the dashboard (%s)', (gymId) => {
  it('members, fees and attendance', async () => {
    const [d, members, fees, att] = await Promise.all([
      getAdminDashboard(gymId),
      listMemberTable(gymId),
      getFeesOverview(gymId),
      getAttendanceOverview(gymId),
    ]);
    expect(members).toHaveLength(180);
    expect(members.filter((m) => m.daysLeft >= 0)).toHaveLength(d.activeMembers);
    expect(fees.duesCount).toBe(d.attention.overdue.count);
    expect(fees.dues).toHaveLength(d.attention.overdue.count);
    expect(fees.pendingAmount).toBe(d.pendingAmount);
    expect(fees.collectedThisMonth).toBe(d.collectedThisMonth);
    expect(fees.trend.slice(-6)).toEqual(d.collectionTrend);
    expect(att.members).toHaveLength(d.activeMembers);
    expect(att.activeCount).toBe(d.activeMembers);
    expect(att.todayCount).toBe(d.todaysCheckIns);
    expect(att.daily.slice(-7).map((p) => p.value)).toEqual(d.weekCheckIns.map((p) => p.value));
  }, 15_000);

  it('member detail and attendance line up with the list', async () => {
    const members = await listMemberTable(gymId);
    const m = members[17];
    const detail = await getMemberDetail(gymId, m.id);
    const a = await getMemberAttendance(gymId, m.id);
    expect(detail?.amountDue).toBe(m.amountDue);
    expect(a?.member.visits30).toBe(m.visits30);
    expect(a?.calendar).toHaveLength(13);
    expect(await getMemberDetail(gymId, 'nope')).toBeNull();
  }, 15_000);
});

describe.each(GYM_IDS)('phase 4 pages agree with the dashboard (%s)', (gymId) => {
  it('renewals, birthdays, inquiries, events and reminders', async () => {
    const [d, ren, bd, inq, ev, rem] = await Promise.all([
      getAdminDashboard(gymId),
      getRenewals(gymId),
      getBirthdays(gymId),
      getInquiries(gymId),
      getEvents(gymId),
      getReminders(gymId),
    ]);
    expect(ren.rows.filter((m) => m.daysLeft >= 0 && m.daysLeft <= 7)).toHaveLength(d.attention.renewalsThisWeek.count);
    expect(bd.rows.filter((b) => b.daysAway === 0)).toHaveLength(d.attention.birthdaysToday.count);
    expect(bd.rows.filter((b) => b.daysAway <= 7).map((b) => b.id)).toEqual(expect.arrayContaining(d.birthdaysThisWeek.map((b) => b.id)));
    expect(inq.rows.filter((q) => q.due)).toHaveLength(d.attention.followUpsDue.count);
    expect(inq.rows.filter((q) => q.status === 'new' || q.status === 'follow_up')).toHaveLength(d.inquiries.open);
    expect(inq.rows.filter((q) => q.status === 'new')).toHaveLength(d.pipeline.new);
    expect(ev.rows.filter((e) => e.state !== 'past').sort((a, b) => a.date.localeCompare(b.date))[0]?.id).toBe(d.nextEvent?.id);
    expect(rem.queue.filter((i) => i.kind === 'due')).toHaveLength(d.attention.overdue.count);
    expect(rem.queue.filter((i) => i.kind === 'birthday')).toHaveLength(d.attention.birthdaysToday.count);
  }, 15_000);

  it('event attendees match the registered count and are stable', async () => {
    const { rows } = await getEvents(gymId);
    const first = await getEvent(gymId, rows[0].id);
    const again = await getEvent(gymId, rows[0].id);
    expect(first?.attendees).toHaveLength(rows[0].registered);
    expect(first?.attendees).toEqual(again?.attendees);
    expect(await getEvent(gymId, 'nope')).toBeNull();
    expect((await getInquiry(gymId, 'nope')).item).toBeNull();
  }, 15_000);
});
