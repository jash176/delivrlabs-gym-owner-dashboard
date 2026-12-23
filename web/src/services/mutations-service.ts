/**
 * Writes against the in-memory mock DB, so a new member, renewal or check-in shows up in
 * every total and list. They last until the page reloads. TODO: replace each with its API call;
 * the hooks that wrap them already invalidate the cache the right way.
 */
import type { GymId } from '@shared/config/gym-config.types';
import { daysBetween, memberStatus } from '@shared/services/derive';
import { getDb, MEMBERSHIP_PLANS, type AttendanceRow, type MemberRow, type MembershipPlanId } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';
import type { MemberStatus } from '@shared/services/types';
import { toISODate } from '@shared/lib/format';

import { offerAdjustment } from '@/lib/offers';
import { quotePayment } from '@/lib/payment-quote';

import { memberBalance } from './balances';
import { applyPayment } from './payments-service';
import { validateOfferUse } from './offers-service';
import { referralOnJoin } from './referrals-service';
import type { PayMethod } from './store';
import { shiftISO, visitsByMember } from './member-stats';

export type { PayMethod } from './store';

export const PLAN_OPTIONS = (Object.keys(MEMBERSHIP_PLANS) as MembershipPlanId[]).map((id) => ({ id, ...MEMBERSHIP_PLANS[id] }));

export type AddMemberInput = {
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  phone: string;
  birthday: string;
  planId: MembershipPlanId;
  startOn: string;
  /** Collected today toward the first term (0 = pay later). */
  paid: number;
  method: PayMethod;
  /** Existing member who referred them. */
  referrerId?: string | null;
  /** Inquiry being converted (marked converted, its referral carried over). */
  fromInquiryId?: string | null;
  /** Offer to apply to the first term. */
  offerId?: string | null;
};

const termDays = (planId: MembershipPlanId) => MEMBERSHIP_PLANS[planId].months * 30;

/**
 * Adds the member with nothing paid, then runs the first payment through the same
 * path as Take payment, so they get a receipt and their dues are right.
 */
export async function addMember(gymId: GymId, input: AddMemberInput): Promise<{ id: string; receiptId: string | null }> {
  await latency(350);
  const db = getDb(gymId);
  const plan = { id: input.planId, ...MEMBERSHIP_PLANS[input.planId] };
  const offer = input.offerId ? validateOfferUse(gymId, input.offerId, { planId: input.planId, kind: 'new' }) : null;
  const adj = offer ? offerAdjustment(offer, plan.price) : { discounts: [], extraDays: [] };
  const id = `m${String(db.members.length + 1).padStart(3, '0')}`;
  const member: MemberRow = {
    id,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    gender: input.gender,
    phone: input.phone.trim(),
    joinedOn: db.today,
    birthday: input.birthday,
    planId: input.planId,
    startOn: input.startOn,
    endOn: shiftISO(input.startOn, termDays(input.planId)),
    price: plan.price,
    paidAmount: 0,
    weeklyFrequency: 3,
  };
  db.members.push(member);
  referralOnJoin(gymId, { memberId: id, referrerId: input.referrerId ?? null, fromInquiryId: input.fromInquiryId ?? null, phone: member.phone, name: `${member.firstName} ${member.lastName}` });
  // Joining = a first term through the same quote as a renewal (offer discount / bonus days included).
  const quote = quotePayment({
    mode: 'renew',
    today: db.today,
    member: { status: 'lapsed', daysLeft: -1, startOn: input.startOn, endOn: input.startOn, price: 0, paidAmount: 0, planName: plan.name, carried: 0 },
    plan,
    startOn: input.startOn,
    amount: input.paid,
    discounts: adj.discounts,
    extraDays: adj.extraDays,
  });
  quote.lines = quote.lines.map((l) => (l.kind === 'term' ? { ...l, label: `${plan.name} membership (joining)` } : l));
  if (quote.paid <= 0) {
    Object.assign(member, { startOn: quote.term!.startOn, endOn: quote.term!.endOn, price: quote.term!.price });
    return { id, receiptId: null };
  }
  const receipt = applyPayment(gymId, member, quote, { mode: 'new', method: input.method, offerId: offer?.id ?? null });
  return { id, receiptId: receipt.id };
}

export type CheckInRow = { memberId: string; name: string; hour: number; source: 'desk' | 'imported' };
export type CheckInCandidate = {
  id: string;
  name: string;
  phone: string;
  planName: string;
  status: MemberStatus;
  daysLeft: number;
  amountDue: number;
  /** Hour of today's most recent check-in, if any. */
  checkedInHour: number | null;
};
export type CheckInData = { today: string; members: CheckInCandidate[]; recent: CheckInRow[]; total: number };

const sources = new WeakMap<AttendanceRow, 'desk'>();
/** A repeat check-in inside this window is treated as a double tap. */
export const CHECKIN_COOLDOWN_HOURS = 2;

export async function getCheckInData(gymId: GymId): Promise<CheckInData> {
  await latency(250);
  const db = getDb(gymId);
  const names = new Map(db.members.map((m) => [m.id, `${m.firstName} ${m.lastName}`]));
  const todays = db.attendance.filter((a) => a.date === db.today);
  const lastHour = new Map<string, number>();
  for (const a of todays) lastHour.set(a.memberId, Math.max(lastHour.get(a.memberId) ?? -1, a.hour));
  const members: CheckInCandidate[] = db.members
    .filter((m) => memberStatus(m, db.today) !== 'lapsed')
    .map((m) => ({
      id: m.id,
      name: `${m.firstName} ${m.lastName}`,
      phone: m.phone,
      planName: MEMBERSHIP_PLANS[m.planId].name,
      status: memberStatus(m, db.today),
      daysLeft: daysBetween(db.today, m.endOn),
      amountDue: memberBalance(db, m),
      checkedInHour: lastHour.get(m.id) ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const recent = [...todays]
    .reverse()
    .sort((a, b) => b.hour - a.hour)
    .slice(0, 6)
    .map((a) => ({ memberId: a.memberId, name: names.get(a.memberId) ?? 'Unknown', hour: a.hour, source: sources.has(a) ? ('desk' as const) : ('imported' as const) }));
  return { today: db.today, members, recent, total: todays.length };
}

export type CheckInResult = { ok: true; hour: number } | { ok: false; reason: 'recent'; hour: number };

/** Records a front-desk check-in unless the same member already checked in within the cooldown. */
export async function checkInMember(gymId: GymId, memberId: string): Promise<CheckInResult> {
  await latency(250);
  const db = getDb(gymId);
  const hour = new Date().getHours();
  const prior = db.attendance.filter((a) => a.memberId === memberId && a.date === db.today).map((a) => a.hour);
  const latest = prior.length ? Math.max(...prior) : null;
  if (latest !== null && hour - latest < CHECKIN_COOLDOWN_HOURS) return { ok: false, reason: 'recent', hour: latest };
  const row: AttendanceRow = { memberId, date: toISODate(new Date()), hour };
  sources.set(row, 'desk');
  db.attendance.push(row);
  const idx = visitsByMember(db);
  const list = idx.get(memberId);
  if (list) list.push(row);
  else idx.set(memberId, [row]);
  return { ok: true, hour };
}
