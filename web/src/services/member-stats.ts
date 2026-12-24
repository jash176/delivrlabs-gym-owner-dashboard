/**
 * Per-member derived figures shared by Members, Fees and Attendance. Built on
 * `@shared/services/derive` so every list agrees with the dashboard.
 */
import { parseISODate, toISODate } from '@shared/lib/format';
import { daysBetween, toMemberSummary } from '@shared/services/derive';
import { planOf, type AttendanceRow, type MemberRow, type MembershipPlanId, type MockDb } from '@shared/services/mock/db';
import type { MemberSummary } from '@shared/services/types';

import { carriedBalance, memberBalance } from './balances';

export type MemberListItem = MemberSummary & {
  /** Display code, e.g. M042. */
  code: string;
  planId: MembershipPlanId;
  /** Plan length in months, for sorting by plan. */
  planMonths: number;
  price: number;
  paidAmount: number;
  joinedOn: string;
  startOn: string;
  lastVisit: string | null;
  /** Days since the last visit; null when never seen in the 90-day window. */
  daysSinceVisit: number | null;
  visits30: number;
  /** Visits in the last 28 days / 4. */
  avgPerWeek: number;
  /** Most common check-in hour (0–23), or null. */
  usualHour: number | null;
  /** Owed from earlier terms (part of `amountDue`). */
  carried: number;
};

const visitIndex = new WeakMap<MockDb, Map<string, AttendanceRow[]>>();

/** Attendance rows grouped by member, oldest first. Cached per DB instance. */
export function visitsByMember(db: MockDb): Map<string, AttendanceRow[]> {
  let idx = visitIndex.get(db);
  if (!idx) {
    idx = new Map();
    for (const a of db.attendance) {
      const list = idx.get(a.memberId);
      if (list) list.push(a);
      else idx.set(a.memberId, [a]);
    }
    for (const list of idx.values()) list.sort((x, y) => x.date.localeCompare(y.date) || x.hour - y.hour);
    visitIndex.set(db, idx);
  }
  return idx;
}

export function shiftISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

function mode(values: number[]): number | null {
  if (!values.length) return null;
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

export function toListItem(db: MockDb, m: MemberRow): MemberListItem {
  const visits = visitsByMember(db).get(m.id) ?? [];
  const since30 = shiftISO(db.today, -29);
  const since28 = shiftISO(db.today, -27);
  const last = visits.length ? visits[visits.length - 1].date : null;
  const plan = planOf(m.planId);
  return {
    ...toMemberSummary(m, db.today),
    code: m.code ?? m.id.toUpperCase(),
    amountDue: memberBalance(db, m),
    carried: carriedBalance(db, m.id),
    planId: m.planId,
    planMonths: plan.months,
    price: m.price,
    paidAmount: m.paidAmount,
    joinedOn: m.joinedOn,
    startOn: m.startOn,
    lastVisit: last,
    daysSinceVisit: last ? daysBetween(last, db.today) : null,
    visits30: visits.filter((v) => v.date >= since30).length,
    avgPerWeek: Math.round((visits.filter((v) => v.date >= since28).length / 4) * 10) / 10,
    usualHour: mode(visits.map((v) => v.hour)),
  };
}

/** Check-ins on each day, keyed by ISO date. */
export function countByDate(db: MockDb): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of db.attendance) m.set(a.date, (m.get(a.date) ?? 0) + 1);
  return m;
}

/** Mean check-ins on today's weekday over the last 8 weeks, up to the current hour (as the dashboard computes it). */
export function typicalByNow(db: MockDb, nowHour = new Date().getHours()): number {
  const counts: number[] = [];
  for (let w = 1; w <= 8; w++) {
    const key = shiftISO(db.today, -7 * w);
    counts.push(db.attendance.filter((a) => a.date === key && a.hour <= nowHour).length);
  }
  return Math.round(counts.reduce((a, b) => a + b, 0) / counts.length);
}
