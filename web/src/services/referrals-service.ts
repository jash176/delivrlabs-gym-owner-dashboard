/**
 * Referral program. A referral follows: lead (inquiry with a referrer) → joined (became a member)
 * → ready (the new member made their first payment) → rewarded / declined (the owner decides).
 * TODO: /referrals endpoints.
 */
import * as remote from '@/data/remote-writes';
import { ready, reloadSnapshot } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { GymId } from '@shared/config/gym-config.types';
import { hashString } from '@shared/lib/hash';

import { referralCodeFor } from '@/lib/referral-code';
import { daysBetween, memberStatus } from '@shared/services/derive';
import { createRng } from '@shared/services/mock/rng';
import { latency } from '@shared/services/network';

import { addDaysISO } from '@/lib/dates';

import { getStore, onStoreBuilt, type MemberCredit, type Referral, type RewardChoice, type WebStore } from './store';

/** A member's referral code: stored on the member (database) or derived (demo). */
export function memberReferralCode(gymId: string, m: { id: string; firstName: string; lastName: string; referralCode?: string }) {
  return m.referralCode ?? referralCodeFor(gymId, m);
}

export { referralCodeFor };

function memberByCode(s: WebStore, code: string) {
  const c = code.toUpperCase();
  return s.db.members.find((m) => memberReferralCode(s.db.gymId, m) === c);
}

const digits = (p: string) => p.replace(/\D/g, '').slice(-10);

function newReferral(s: WebStore, r: Omit<Referral, 'id' | 'createdOn' | 'status' | 'reward'> & Partial<Pick<Referral, 'status' | 'createdOn'>>): Referral {
  const ref: Referral = { id: `rf${s.referrals.length + 1}`, createdOn: s.db.today, status: 'lead', reward: null, ...r };
  s.referrals.push(ref);
  return ref;
}

/** Seed: referrals for existing "Referral" inquiries and a few members who joined through a friend. */
onStoreBuilt((s, gymId) => {
  const rng = createRng(hashString(`${gymId}:referrals`));
  const active = s.db.members.filter((m) => daysBetween(s.db.today, m.endOn) >= 0);
  for (const q of s.db.inquiries.filter((x) => x.source === 'Referral')) {
    const referrer = active[Math.floor(rng.next() * active.length)];
    newReferral(s, { referrerId: referrer.id, referredName: q.name, referredPhone: q.phone, inquiryId: q.id, memberId: null, via: 'inquiry', createdOn: q.createdOn, status: q.status === 'converted' ? 'joined' : q.status === 'lost' ? 'declined' : 'lead' });
  }
  const recent = s.db.members.filter((m) => daysBetween(m.joinedOn, s.db.today) <= 75 && m.paidAmount > 0);
  recent.slice(0, 6).forEach((m, i) => {
    const referrer = active[Math.floor(rng.next() * active.length)];
    if (referrer.id === m.id) return;
    const rewarded = i % 3 === 0;
    const ref = newReferral(s, { referrerId: referrer.id, referredName: `${m.firstName} ${m.lastName}`, referredPhone: m.phone, inquiryId: null, memberId: m.id, via: 'member', createdOn: m.joinedOn, status: rewarded ? 'rewarded' : 'ready' });
    if (rewarded) ref.reward = { type: 'days', days: 30, on: m.joinedOn, note: '', appliedNow: true };
  });

  // New leads from the form: attach the referrer from ?ref= or the "Referred by" answer.
  s.onLeadIngested = (inquiryId, meta) => {
    const q = s.db.inquiries.find((x) => x.id === inquiryId);
    if (!q) return;
    let referrer = meta.refCode ? memberByCode(s, meta.refCode) : undefined;
    const typed = meta.values.referredBy?.trim();
    if (!referrer && typed) {
      const d = digits(typed);
      referrer = s.db.members.find((m) => (d.length >= 10 && digits(m.phone) === d) || `${m.firstName} ${m.lastName}`.toLowerCase() === typed.toLowerCase());
    }
    if (referrer && !s.referrals.some((r) => r.inquiryId === inquiryId)) {
      newReferral(s, { referrerId: referrer.id, referredName: q.name, referredPhone: q.phone, inquiryId, memberId: null, via: 'form', createdOn: q.createdOn });
    }
  };
  s.onInquiryCreated = (inquiryId, referrerId) => {
    const q = s.db.inquiries.find((x) => x.id === inquiryId);
    if (q && referrerId) newReferral(s, { referrerId, referredName: q.name, referredPhone: q.phone, inquiryId, memberId: null, via: 'inquiry' });
  };
});

/** Called when a member is added: link or create their referral. */
export function referralOnJoin(gymId: GymId, input: { memberId: string; referrerId: string | null; fromInquiryId: string | null; phone: string; name: string }) {
  const s = getStore(gymId);
  let ref =
    (input.fromInquiryId ? s.referrals.find((r) => r.inquiryId === input.fromInquiryId && !r.memberId) : undefined) ??
    s.referrals.find((r) => !r.memberId && r.status === 'lead' && digits(r.referredPhone) === digits(input.phone));
  if (!ref && input.referrerId) {
    ref = newReferral(s, { referrerId: input.referrerId, referredName: input.name, referredPhone: input.phone, inquiryId: input.fromInquiryId, memberId: null, via: 'member' });
  }
  if (ref) {
    ref.memberId = input.memberId;
    ref.status = 'joined';
  }
  if (input.fromInquiryId) {
    const q = s.db.inquiries.find((x) => x.id === input.fromInquiryId);
    if (q) q.status = 'converted';
  }
}

/** Called after any membership payment: a referred member's first payment makes the referral ready to reward. */
export function referralOnPayment(gymId: GymId, memberId: string, paid: number) {
  if (paid <= 0) return;
  for (const r of getStore(gymId).referrals) if (r.memberId === memberId && r.status === 'joined') r.status = 'ready';
}

export type ReferralItem = Referral & {
  referrerName: string;
  referrerPhone: string;
  referrerFirstName: string;
  referredMemberName: string | null;
  referrerEndOn: string | null;
  /** Days left on the referrer's term (negative = ended). */
  referrerDaysLeft: number | null;
};

function toItem(s: WebStore, r: Referral): ReferralItem {
  const ref = s.db.members.find((m) => m.id === r.referrerId);
  const joined = r.memberId ? s.db.members.find((m) => m.id === r.memberId) : null;
  return {
    ...r,
    referrerName: ref ? `${ref.firstName} ${ref.lastName}` : 'Unknown member',
    referrerFirstName: ref?.firstName ?? 'Member',
    referrerPhone: ref?.phone ?? '',
    referredMemberName: joined ? `${joined.firstName} ${joined.lastName}` : null,
    referrerEndOn: ref?.endOn ?? null,
    referrerDaysLeft: ref ? daysBetween(s.db.today, ref.endOn) : null,
  };
}

export type ReferralsOverview = {
  today: string;
  rows: ReferralItem[];
  leaders: { memberId: string; name: string; joined: number; total: number; rewards: number }[];
  daysGiven: number;
  moneyGiven: number;
  lastReward: RewardChoice | null;
};

export async function getReferrals(gymId: GymId): Promise<ReferralsOverview> {
  await ready(gymId);
  await latency(300);
  const s = getStore(gymId);
  const rows = s.referrals.map((r) => toItem(s, r)).reverse();
  const byRef = new Map<string, ReferralsOverview['leaders'][number]>();
  for (const r of rows) {
    const e = byRef.get(r.referrerId) ?? { memberId: r.referrerId, name: r.referrerName, joined: 0, total: 0, rewards: 0 };
    e.total++;
    if (r.memberId) e.joined++;
    if (r.status === 'rewarded') e.rewards++;
    byRef.set(r.referrerId, e);
  }
  const rewarded = s.referrals.filter((r) => r.reward);
  return {
    today: s.db.today,
    rows,
    leaders: [...byRef.values()].sort((a, b) => b.joined - a.joined || b.total - a.total || a.name.localeCompare(b.name)),
    daysGiven: rewarded.reduce((t, r) => t + (r.reward?.type === 'days' ? r.reward.days : 0), 0),
    moneyGiven: rewarded.reduce((t, r) => t + (r.reward?.type === 'amount' ? r.reward.amount : 0), 0),
    lastReward: s.lastReward,
  };
}

export type RewardInput = { referralId: string; choice: RewardChoice; note?: string };

/**
 * Grant (or decline) the reward. Days go straight onto the referrer's current term when it's running;
 * if it has ended they wait as a credit for the next renewal. ₹ and % become a credit for the next renewal.
 */
export async function rewardReferral(gymId: GymId, input: RewardInput): Promise<ReferralItem> {
  if (isSupabase()) {
    await remote.rewardReferral(input.referralId, input.choice, input.note?.trim() ?? '');
    await reloadSnapshot(gymId);
    const s = getStore(gymId);
    const r = s.referrals.find((x) => x.id === input.referralId);
    if (!r) throw new Error('Referral not found');
    return toItem(s, r);
  }
  await latency(300);
  const s = getStore(gymId);
  const r = s.referrals.find((x) => x.id === input.referralId);
  if (!r) throw new Error('Referral not found');
  if (r.status === 'rewarded' || r.status === 'declined') throw new Error('This referral is already closed');
  const referrer = s.db.members.find((m) => m.id === r.referrerId);
  if (!referrer) throw new Error('Referrer not found');
  const c = input.choice;
  let appliedNow = false;
  if (c.type === 'none') {
    r.status = 'declined';
  } else {
    if (c.type === 'days' && memberStatus(referrer, s.db.today) !== 'lapsed' && daysBetween(s.db.today, referrer.endOn) >= 0) {
      referrer.endOn = addDaysISO(referrer.endOn, c.days);
      // Keep a later "void & redo" from wiping these days.
      for (const snap of s.snapshots.values()) if (snap.memberId === referrer.id) snap.before.endOn = addDaysISO(snap.before.endOn, c.days);
      appliedNow = true;
    }
    if (!appliedNow) {
      const credit: MemberCredit = {
        id: `cr${s.credits.length + 1}`,
        memberId: referrer.id,
        kind: c.type === 'days' ? 'days' : c.type,
        value: c.type === 'days' ? c.days : c.type === 'amount' ? c.amount : c.percent,
        label: `Referral reward (${r.referredName})`,
        referralId: r.id,
        usedOnReceipt: null,
      };
      s.credits.push(credit);
    }
    r.status = 'rewarded';
  }
  r.reward = { ...c, on: s.db.today, note: input.note?.trim() ?? '', appliedNow } as Referral['reward'];
  s.lastReward = c;
  return toItem(s, r);
}

export type MemberReferralInfo = {
  code: string;
  referredBy: { referralId: string; memberId: string; name: string } | null;
  referrals: ReferralItem[];
  credits: MemberCredit[];
};

export async function getMemberReferrals(gymId: GymId, memberId: string): Promise<MemberReferralInfo | null> {
  await ready(gymId);
  await latency(150);
  const s = getStore(gymId);
  const m = s.db.members.find((x) => x.id === memberId);
  if (!m) return null;
  const by = s.referrals.find((r) => r.memberId === memberId);
  const byItem = by ? toItem(s, by) : null;
  return {
    code: memberReferralCode(gymId, m),
    referredBy: byItem ? { referralId: byItem.id, memberId: byItem.referrerId, name: byItem.referrerName } : null,
    referrals: s.referrals.filter((r) => r.referrerId === memberId).map((r) => toItem(s, r)).reverse(),
    credits: s.credits.filter((c) => c.memberId === memberId && !c.usedOnReceipt),
  };
}

/** Public: first name of the member behind a referral code (shown on the lead form). */
export async function resolveReferralCode(gymId: GymId, code: string): Promise<string | null> {
  if (isSupabase()) {
    return remote.resolveReferralCode(gymId, code);
  }
  const m = memberByCode(getStore(gymId), code);
  return m ? m.firstName : null;
}

export function referralForInquiry(gymId: GymId, inquiryId: string): ReferralItem | null {
  const s = getStore(gymId);
  const r = s.referrals.find((x) => x.inquiryId === inquiryId);
  return r ? toItem(s, r) : null;
}
