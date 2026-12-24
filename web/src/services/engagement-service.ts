/** Renewals, reminders and birthdays. Derived through `derive.ts` so counts match the dashboard. */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { GymId } from '@shared/config/gym-config.types';
import { parseISODate } from '@shared/lib/format';
import { daysBetween, daysToBirthday, memberStatus, renewalsWithin } from '@shared/services/derive';
import { getDb } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';

import { memberBalance, membersOwing } from './balances';
import { toListItem, type MemberListItem } from './member-stats';

export type RenewalsData = { today: string; rows: MemberListItem[] };

/** Everyone whose term ends within ±30 days: upcoming renewals and recently ended terms. */
export async function getRenewals(gymId: GymId): Promise<RenewalsData> {
  await ready(gymId);
  await latency(380);
  const db = getDb(gymId);
  const rows = db.members
    .filter((m) => {
      const left = daysBetween(db.today, m.endOn);
      return left >= -30 && left <= 30;
    })
    .map((m) => toListItem(db, m));
  return { today: db.today, rows };
}

export type ReminderKind = 'due' | 'renewal' | 'birthday';

export type QueueItem = {
  id: string;
  memberId: string;
  name: string;
  phone: string;
  kind: ReminderKind;
  /** Amount for dues; days left for renewals; 0 for birthdays. */
  amount: number;
  daysLeft: number;
  /** Higher = more urgent. */
  priority: number;
};

export type ReminderLogItem = {
  id: string;
  memberId: string;
  memberName: string;
  kind: ReminderKind;
  sentOn: string;
  channel: 'WhatsApp' | 'SMS';
};

export type RemindersData = { today: string; queue: QueueItem[]; history: ReminderLogItem[] };

export async function getReminders(gymId: GymId): Promise<RemindersData> {
  await ready(gymId);
  await latency(380);
  const db = getDb(gymId);
  const byId = new Map(db.members.map((m) => [m.id, m]));
  const base = (m: (typeof db.members)[number]) => ({ memberId: m.id, name: `${m.firstName} ${m.lastName}`, phone: m.phone });

  const queue: QueueItem[] = [
    ...membersOwing(db).map((m) => ({
      ...base(m),
      id: `due:${m.id}`,
      kind: 'due' as const,
      amount: memberBalance(db, m),
      daysLeft: daysBetween(db.today, m.endOn),
      priority: memberStatus(m, db.today) === 'overdue' ? 2 : 1,
    })),
    ...renewalsWithin(db, 3).map((m) => ({
      ...base(m),
      id: `renewal:${m.id}`,
      kind: 'renewal' as const,
      amount: 0,
      daysLeft: daysBetween(db.today, m.endOn),
      priority: (daysBetween(db.today, m.endOn) <= 1 ? 2.5 : 1.5) - daysBetween(db.today, m.endOn) / 10,
    })),
    ...db.members
      .filter((m) => memberStatus(m, db.today) !== 'lapsed' && daysToBirthday(m, db.today) === 0)
      .map((m) => ({ ...base(m), id: `birthday:${m.id}`, kind: 'birthday' as const, amount: 0, daysLeft: 0, priority: 0.5 })),
  ];

  const history: ReminderLogItem[] = db.reminders.map((r) => {
    const m = byId.get(r.memberId);
    return { id: r.id, memberId: r.memberId, memberName: m ? `${m.firstName} ${m.lastName}` : 'Unknown', kind: r.kind, sentOn: r.sentOn, channel: r.channel };
  });

  return { today: db.today, queue, history };
}

export type BirthdayItem = {
  id: string;
  name: string;
  firstName: string;
  phone: string;
  planName: string;
  /** ISO date of the next birthday. */
  nextOn: string;
  daysAway: number;
  turning: number;
};

export async function getBirthdays(gymId: GymId): Promise<{ today: string; rows: BirthdayItem[] }> {
  await ready(gymId);
  await latency(320);
  const db = getDb(gymId);
  const today = parseISODate(db.today);
  const rows = db.members
    .map((m) => ({ m, days: daysToBirthday(m, db.today) }))
    .filter((x) => x.days <= 30 && memberStatus(x.m, db.today) !== 'lapsed')
    .map(({ m, days }) => {
      const next = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
      const item = toListItem(db, m);
      return {
        id: m.id,
        name: item.name,
        firstName: m.firstName,
        phone: m.phone,
        planName: item.planName,
        nextOn: `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`,
        daysAway: days,
        turning: next.getFullYear() - Number(m.birthday.slice(0, 4)),
      };
    });
  return { today: db.today, rows };
}

/**
 * Records that a reminder went out (after the owner opened the WhatsApp link), so the member's
 * history and the Reminders page show it. The message itself is sent by WhatsApp, not by us.
 */
export async function logReminder(gymId: GymId, input: { memberId: string; kind: ReminderKind; channel?: 'WhatsApp' | 'SMS' }): Promise<void> {
  if (isSupabase()) {
    await remote.logReminder(input.memberId, input.kind, input.channel ?? 'WhatsApp');
    markSnapshotStale(gymId);
    return;
  }
  const db = getDb(gymId);
  db.reminders.push({ id: `r${db.reminders.length + 1}-${Date.now().toString(36)}`, memberId: input.memberId, kind: input.kind, sentOn: db.today, channel: input.channel ?? 'WhatsApp' });
}
