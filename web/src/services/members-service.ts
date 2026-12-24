import { ready } from '@/data/snapshot';
import type { GymId } from '@shared/config/gym-config.types';
import { parseISODate } from '@shared/lib/format';
import { daysToBirthday } from '@shared/services/derive';
import { getDb, planOf } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';

import { toListItem, type MemberListItem } from './member-stats';
import { getStore } from './store';

export type PaymentItem = {
  id: string;
  memberId: string;
  memberName: string;
  amount: number;
  paidOn: string;
  planName: string;
  method: 'UPI' | 'Cash' | 'Card';
  /** Receipt issued for this payment (every payment has one). */
  receiptId?: string;
  receiptNumber?: string;
};

export type ReminderItem = { id: string; kind: 'due' | 'renewal' | 'birthday'; sentOn: string; channel: 'WhatsApp' | 'SMS' };

export type MemberDetail = MemberListItem & {
  gender: 'M' | 'F';
  birthday: string;
  age: number;
  daysToBirthday: number;
  /** Length of the current term in days, for the progress ring. */
  termDays: number;
  payments: PaymentItem[];
  reminders: ReminderItem[];
};

/** Every member (including lapsed) for the Members table. Filtering happens in the view. */
export async function listMemberTable(gymId: GymId): Promise<MemberListItem[]> {
  await ready(gymId);
  await latency(350);
  const db = getDb(gymId);
  return db.members.map((m) => toListItem(db, m));
}

export async function getMemberDetail(gymId: GymId, id: string): Promise<MemberDetail | null> {
  await ready(gymId);
  await latency(300);
  const db = getDb(gymId);
  const m = db.members.find((x) => x.id === id);
  if (!m) return null;
  const name = `${m.firstName} ${m.lastName}`;
  const receiptByPayment = new Map(getStore(gymId).receipts.filter((r) => r.paymentId).map((r) => [r.paymentId!, r]));
  const today = parseISODate(db.today);
  const dob = parseISODate(m.birthday);
  let age = today.getFullYear() - dob.getFullYear();
  if (today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())) age--;
  return {
    ...toListItem(db, m),
    gender: m.gender,
    birthday: m.birthday,
    age,
    daysToBirthday: daysToBirthday(m, db.today),
    termDays: Math.round((parseISODate(m.endOn).getTime() - parseISODate(m.startOn).getTime()) / 86_400_000),
    payments: db.payments
      .filter((p) => p.memberId === id)
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
      .map((p) => {
        const r = receiptByPayment.get(p.id);
        return { id: p.id, memberId: id, memberName: name, amount: p.amount, paidOn: p.paidOn, planName: planOf(p.planId).name, method: p.method, receiptId: r?.id, receiptNumber: r?.number };
      }),
    reminders: db.reminders
      .filter((r) => r.memberId === id)
      .sort((a, b) => b.sentOn.localeCompare(a.sentOn))
      .map(({ id: rid, kind, sentOn, channel }) => ({ id: rid, kind, sentOn, channel })),
  };
}
