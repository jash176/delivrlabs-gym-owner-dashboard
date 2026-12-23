/** Mirrors mobile `src/services/owner-service.ts` — keep behaviour identical. */
import type { GymId } from '@shared/config/gym-config.types';
import { arr, collectedInMonth, mrr } from '@shared/lib/finance';
import { parseISODate, toISODate } from '@shared/lib/format';

import {
  activeMembers,
  amountDue,
  daysBetween,
  daysToBirthday,
  followUpsDue,
  memberStatus,
  membersWithDues,
  nextEvent,
  renewalsWithin,
  toEventSummary,
  toMemberSummary,
} from './derive';
import { getDb, MEMBERSHIP_PLANS } from './mock/db';
import { latency } from './network';
import type { MemberStatus, MemberSummary, OwnerDashboard, SeriesPoint } from './types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export async function getOwnerDashboard(gymId: GymId): Promise<OwnerDashboard> {
  await latency(450);
  const db = getDb(gymId);
  const today = parseISODate(db.today);
  const active = activeMembers(db);
  const dues = membersWithDues(db);

  const collectionTrend: SeriesPoint[] = [];
  for (let back = 5; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth() - back, 1);
    collectionTrend.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: MONTHS[d.getMonth()],
      value: collectedInMonth(db.payments, d.getFullYear(), d.getMonth()),
    });
  }

  const prevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevCutoff = toISODate(new Date(prevMonth.getFullYear(), prevMonth.getMonth(), today.getDate()));
  const prevPrefix = toISODate(prevMonth).slice(0, 7);
  const collectedLastMonthToDate = db.payments
    .filter((p) => p.paidOn.startsWith(prevPrefix) && p.paidOn <= prevCutoff)
    .reduce((s, p) => s + p.amount, 0);

  const countByDate = new Map<string, number>();
  for (const a of db.attendance) countByDate.set(a.date, (countByDate.get(a.date) ?? 0) + 1);

  const weekCheckIns: SeriesPoint[] = [];
  for (let back = 6; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const key = toISODate(d);
    weekCheckIns.push({ key, label: back === 0 ? 'Today' : DAYS[d.getDay()], value: countByDate.get(key) ?? 0 });
  }

  const nowHour = new Date().getHours();
  const sameWeekday: number[] = [];
  for (let w = 1; w <= 8; w++) {
    const key = toISODate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7 * w));
    sameWeekday.push(db.attendance.filter((a) => a.date === key && a.hour <= nowHour).length);
  }

  const birthdays = db.members
    .map((m) => ({ m, days: daysToBirthday(m, db.today) }))
    .filter((x) => x.days <= 7 && memberStatus(x.m, db.today) !== 'lapsed')
    .sort((a, b) => a.days - b.days);

  const followUps = followUpsDue(db);
  const monthPrefix = db.today.slice(0, 7);
  const next = nextEvent(db);

  return {
    activeMembers: active.length,
    joinedThisMonth: db.members.filter((m) => m.joinedOn.startsWith(monthPrefix)).length,
    collectedThisMonth: collectedInMonth(db.payments, today.getFullYear(), today.getMonth()),
    collectedLastMonthToDate,
    collectionTrend,
    pendingAmount: dues.reduce((s, m) => s + amountDue(m, db.today), 0),
    todaysCheckIns: countByDate.get(db.today) ?? 0,
    typicalCheckIns: Math.round(sameWeekday.reduce((a, b) => a + b, 0) / sameWeekday.length),
    weekCheckIns,
    mrr: mrr(active.map((m) => ({ price: m.price, months: MEMBERSHIP_PLANS[m.planId].months }))),
    arr: arr(active.map((m) => ({ price: m.price, months: MEMBERSHIP_PLANS[m.planId].months }))),
    attention: {
      overdue: { count: dues.length, amount: dues.reduce((s, m) => s + amountDue(m, db.today), 0) },
      renewalsThisWeek: { count: renewalsWithin(db, 7).length },
      followUpsDue: { count: followUps.length },
      birthdaysToday: {
        count: birthdays.filter((b) => b.days === 0).length,
        names: birthdays.filter((b) => b.days === 0).map((b) => b.m.firstName),
      },
    },
    upcomingRenewals: renewalsWithin(db, 7)
      .slice(0, 3)
      .map((m) => toMemberSummary(m, db.today)),
    inquiries: {
      open: db.inquiries.filter((q) => q.status === 'new' || q.status === 'follow_up').length,
      followUpsDue: followUps.length,
      convertedThisMonth: db.inquiries.filter((q) => q.status === 'converted' && q.createdOn.startsWith(monthPrefix))
        .length,
    },
    nextEvent: next ? toEventSummary(next, db.today) : null,
    birthdaysThisWeek: birthdays.slice(0, 5).map(({ m, days }) => ({
      id: m.id,
      name: `${m.firstName} ${m.lastName}`,
      daysAway: days,
      turning: yearAfter(db.today, days) - Number(m.birthday.slice(0, 4)),
    })),
  };
}

/** Calendar year of the date `days` after `today`. */
function yearAfter(today: string, days: number): number {
  const t = parseISODate(today);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + days).getFullYear();
}

export type MemberFilter = 'all' | MemberStatus | 'dues';

export async function listMembers(gymId: GymId, filter: MemberFilter = 'all'): Promise<MemberSummary[]> {
  await latency(350);
  const db = getDb(gymId);
  return db.members
    .filter((m) => {
      if (filter === 'all') return memberStatus(m, db.today) !== 'lapsed';
      if (filter === 'dues') return amountDue(m, db.today) > 0;
      if (filter === 'active') return daysBetween(db.today, m.endOn) >= 0;
      return memberStatus(m, db.today) === filter;
    })
    .map((m) => toMemberSummary(m, db.today))
    .sort((a, b) => a.name.localeCompare(b.name));
}
