/**
 * Offers: created by the owner, sent as click-to-send WhatsApp messages, redeemed in
 * Take payment / Add member. TODO: /offers endpoints; WhatsApp Business API later.
 */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import { demoGym } from '@shared/config/gyms';
import type { GymId } from '@shared/config/gym-config.types';
import { daysBetween, daysToBirthday, memberStatus } from '@shared/services/derive';
import { latency } from '@shared/services/network';

import { addDaysISO } from '@/lib/dates';
import { checkOffer, offerState, type OfferState } from '@/lib/offers';

import { memberBalance } from './balances';
import { getStore, onStoreBuilt, type Offer, type WebStore } from './store';

const DEFAULT_MESSAGE = 'Hi {name}! {gym} has a special for you: {offer}. Use code {code} at the desk. Valid till {validTill}.';

onStoreBuilt((s, gymId) => {
  const t = s.db.today;
  const short = demoGym(gymId)?.shortName ?? 'Gym';
  const mk = (o: Omit<Offer, 'createdOn' | 'message'> & { message?: string }): Offer => ({ createdOn: addDaysISO(t, -20), message: DEFAULT_MESSAGE, ...o });
  s.offers.push(
    mk({ id: 'of1', title: 'New Year 20% off', type: 'percent', value: 20, plans: ['quarterly', 'half_yearly', 'annual'], forNew: true, forRenewals: true, validFrom: addDaysISO(t, -8), validTo: addDaysISO(t, 18), code: 'NEWYEAR20', maxRedemptions: null }),
    mk({ id: 'of2', title: 'Bring back: 15 free days', type: 'days', value: 15, plans: [], forNew: false, forRenewals: true, validFrom: addDaysISO(t, -3), validTo: addDaysISO(t, 27), code: 'COMEBACK', maxRedemptions: 40, message: `Hi {name}, we miss you at ${short}! Renew now and get {offer}. Code {code}, valid till {validTill}.` }),
    mk({ id: 'of3', title: 'Summer joining fee waived', type: 'joining', value: 500, plans: [], forNew: true, forRenewals: false, validFrom: addDaysISO(t, 10), validTo: addDaysISO(t, 60), code: 'SUMMER', maxRedemptions: 50 }),
    mk({ id: 'of4', title: 'Diwali ₹750 off', type: 'amount', value: 750, plans: ['half_yearly', 'annual'], forNew: true, forRenewals: true, validFrom: addDaysISO(t, -70), validTo: addDaysISO(t, -50), code: 'DIWALI750', maxRedemptions: null }),
  );
});

function redemptions(s: WebStore, offerId: string) {
  return s.receipts.filter((r) => r.offerId === offerId && !r.voided);
}

export type OfferItem = Offer & { state: OfferState; sent: number; redeemed: number; revenue: number };

function toItem(s: WebStore, o: Offer): OfferItem {
  const red = redemptions(s, o.id);
  return {
    ...o,
    state: offerState(o, s.db.today, red.length),
    sent: new Set(s.offerSends.filter((x) => x.offerId === o.id).map((x) => `${x.targetKind}:${x.targetId}`)).size,
    redeemed: red.length,
    revenue: red.reduce((t, r) => t + r.paid, 0),
  };
}

export async function listOffers(gymId: GymId): Promise<{ today: string; rows: OfferItem[] }> {
  await ready(gymId);
  await latency(300);
  const s = getStore(gymId);
  return { today: s.db.today, rows: s.offers.map((o) => toItem(s, o)) };
}

export async function getOffer(gymId: GymId, id: string): Promise<{ today: string; offer: OfferItem } | null> {
  await ready(gymId);
  await latency(200);
  const s = getStore(gymId);
  const o = s.offers.find((x) => x.id === id);
  return o ? { today: s.db.today, offer: toItem(s, o) } : null;
}

export type OfferInput = Omit<Offer, 'id' | 'createdOn'> & { id?: string };

export async function saveOffer(gymId: GymId, input: OfferInput): Promise<{ id: string }> {
  if (isSupabase()) {
    const id = await remote.saveOffer(gymId, { ...input, id: input.id ?? null });
    markSnapshotStale(gymId);
    return { id };
  }
  await latency(300);
  const s = getStore(gymId);
  const code = input.code.trim().toUpperCase();
  if (!code) throw new Error('Add a code');
  if (s.offers.some((o) => o.code === code && o.id !== input.id)) throw new Error(`Code ${code} is already used by another offer`);
  if (input.validTo < input.validFrom) throw new Error('The end date is before the start date');
  if (input.id) {
    const o = s.offers.find((x) => x.id === input.id);
    if (!o) throw new Error('Offer not found');
    Object.assign(o, { ...input, code });
    return { id: o.id };
  }
  const id = `of${s.offers.length + 1}-${Date.now().toString(36)}`;
  s.offers.push({ ...input, id, code, createdOn: s.db.today });
  return { id };
}

export type Audience = 'active' | 'expiring' | 'lapsed' | 'inquiries' | 'birthdays';

export type AudiencePerson = { kind: 'member' | 'inquiry'; id: string; name: string; firstName: string; phone: string; detail: string; sentOn: string | null };

export async function getOfferAudience(gymId: GymId, offerId: string, audience: Audience): Promise<AudiencePerson[]> {
  await ready(gymId);
  await latency(250);
  const s = getStore(gymId);
  const db = s.db;
  const sentOn = new Map(s.offerSends.filter((x) => x.offerId === offerId).map((x) => [`${x.targetKind}:${x.targetId}`, x.sentOn]));
  if (audience === 'inquiries') {
    return db.inquiries
      .filter((q) => q.status === 'new' || q.status === 'follow_up')
      .map((q) => ({ kind: 'inquiry' as const, id: q.id, name: q.name, firstName: q.name.split(' ')[0], phone: q.phone, detail: `Inquiry · ${q.interest}`, sentOn: sentOn.get(`inquiry:${q.id}`) ?? null }));
  }
  const pick = db.members.filter((m) => {
    const st = memberStatus(m, db.today);
    const left = daysBetween(db.today, m.endOn);
    if (audience === 'active') return left >= 0;
    if (audience === 'expiring') return left >= 0 && left <= 30;
    if (audience === 'lapsed') return left < 0 && left >= -90;
    return st !== 'lapsed' && daysToBirthday(m, db.today) <= 30;
  });
  return pick
    .map((m) => {
      const left = daysBetween(db.today, m.endOn);
      const owes = memberBalance(db, m);
      return {
        kind: 'member' as const,
        id: m.id,
        name: `${m.firstName} ${m.lastName}`,
        firstName: m.firstName,
        phone: m.phone,
        detail: left >= 0 ? `Ends in ${left} day${left === 1 ? '' : 's'}${owes ? ' · owes' : ''}` : `Ended ${-left} days ago`,
        sentOn: sentOn.get(`member:${m.id}`) ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function markOfferSent(gymId: GymId, input: { offerId: string; kind: 'member' | 'inquiry'; id: string }): Promise<void> {
  if (isSupabase()) {
    await remote.markOfferSent(input.offerId, input.kind, input.id);
    markSnapshotStale(gymId);
    return;
  }
  const s = getStore(gymId);
  s.offerSends.push({ offerId: input.offerId, targetKind: input.kind, targetId: input.id, sentOn: s.db.today });
}

/** Offers that could apply right now (Take payment / Add member decide per plan with `checkOffer`). */
export function liveOffers(gymId: GymId) {
  const s = getStore(gymId);
  return s.offers.map((o) => ({ ...o, redemptions: redemptions(s, o.id).length })).filter((o) => offerState(o, s.db.today, o.redemptions) === 'active');
}

export function validateOfferUse(gymId: GymId, offerId: string, ctx: { planId: string; kind: 'new' | 'renew' }) {
  const s = getStore(gymId);
  const o = s.offers.find((x) => x.id === offerId);
  if (!o) throw new Error('Offer not found');
  const check = checkOffer(o, { ...ctx, today: s.db.today, redemptions: redemptions(s, o.id).length });
  if (!check.ok) throw new Error(`Offer ${o.code}: ${check.reason}`);
  return o;
}
