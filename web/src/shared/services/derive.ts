/** Mirrors mobile `src/services/derive.ts` — keep behaviour identical. */
/**
 * Shared derivations over the mock DB. Every service computes its numbers through
 * these helpers so "active members", "dues" etc. agree on every screen.
 */
import { parseISODate } from '@shared/lib/format';

import { MEMBERSHIP_PLANS, type EventRow, type MemberRow, type MockDb } from './mock/db';
import type { EventSummary, MemberStatus, MemberSummary } from './types';

const DAY = 86_400_000;

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / DAY);
}

export function memberStatus(m: MemberRow, today: string): MemberStatus {
  const left = daysBetween(today, m.endOn);
  if (left < 0) return left >= -30 ? 'overdue' : 'lapsed';
  if (left <= 7) return 'expiring';
  return 'active';
}

/** Active = current term has not ended (includes "expiring"). */
export function isActive(m: MemberRow, today: string): boolean {
  return daysBetween(today, m.endOn) >= 0;
}

/** Amount owed: unpaid balance on the current term, or a full renewal if recently lapsed. */
export function amountDue(m: MemberRow, today: string): number {
  const status = memberStatus(m, today);
  if (status === 'overdue') return m.price + (m.price - m.paidAmount);
  if (status === 'lapsed') return 0;
  return m.price - m.paidAmount;
}

export function toMemberSummary(m: MemberRow, today: string): MemberSummary {
  return {
    id: m.id,
    name: `${m.firstName} ${m.lastName}`,
    firstName: m.firstName,
    phone: m.phone,
    planName: MEMBERSHIP_PLANS[m.planId].name,
    endOn: m.endOn,
    daysLeft: daysBetween(today, m.endOn),
    status: memberStatus(m, today),
    amountDue: amountDue(m, today),
  };
}

export function activeMembers(db: MockDb): MemberRow[] {
  return db.members.filter((m) => isActive(m, db.today));
}

export function membersWithDues(db: MockDb): MemberRow[] {
  return db.members.filter((m) => amountDue(m, db.today) > 0);
}

/** Active members whose term ends within the next `days` days (inclusive). */
export function renewalsWithin(db: MockDb, days: number): MemberRow[] {
  return db.members
    .filter((m) => {
      const left = daysBetween(db.today, m.endOn);
      return left >= 0 && left <= days;
    })
    .sort((a, b) => a.endOn.localeCompare(b.endOn));
}

/** Days until the member's next birthday (0 = today). */
export function daysToBirthday(m: MemberRow, today: string): number {
  const t = parseISODate(today);
  const b = parseISODate(m.birthday);
  let next = new Date(t.getFullYear(), b.getMonth(), b.getDate());
  if (next.getTime() < t.getTime()) next = new Date(t.getFullYear() + 1, b.getMonth(), b.getDate());
  return Math.round((next.getTime() - t.getTime()) / DAY);
}

export function followUpsDue(db: MockDb) {
  return db.inquiries.filter(
    (q) => (q.status === 'new' || q.status === 'follow_up') && daysBetween(q.followUpOn, db.today) >= 0,
  );
}

export function toEventSummary(e: EventRow, today: string): EventSummary {
  return {
    id: e.id,
    title: e.title,
    kind: e.kind,
    date: e.date,
    startHour: e.startHour,
    startMinute: e.startMinute,
    durationMins: e.durationMins,
    daysAway: daysBetween(today, e.date),
    registered: e.registered,
    capacity: e.capacity,
    spotsLeft: e.capacity - e.registered,
    host: e.host,
    location: e.location,
  };
}

export function nextEvent(db: MockDb): EventRow | undefined {
  return db.events
    .filter((e) => daysBetween(db.today, e.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** Monday-based start of week for an ISO date. */
export function weekStart(isoDate: string): Date {
  const d = parseISODate(isoDate);
  const dow = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
}
