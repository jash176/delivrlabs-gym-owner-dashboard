/**
 * Take payment (renew or pay balance), receipts and voids. Every membership payment
 * goes through here, so days, dues, collections and receipts always agree.
 * TODO: POST /payments (server allocates the receipt number atomically).
 */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import { demoGym } from '@shared/config/gyms';
import type { GymId } from '@shared/config/gym-config.types';
import { daysBetween, memberStatus } from '@shared/services/derive';
import { planOf, type MemberRow, type MembershipPlanId } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';

import { creditAdjustments, financialYear, quotePayment, type PaymentMode, type Quote, type QuoteMember } from '@/lib/payment-quote';

import { getOwnerProfile } from './owner';
import { offerAdjustment } from '@/lib/offers';

import { carriedBalance } from './balances';
import { liveOffers, validateOfferUse } from './offers-service';
import { referralOnPayment } from './referrals-service';
import { getStore, nextReceiptNumber, type PayMethod, type Receipt, type WebStore } from './store';

export type { PayMethod, Receipt } from './store';

export type TakePaymentInput = {
  memberId: string;
  mode: PaymentMode;
  planId?: MembershipPlanId;
  startOn?: string;
  amount: number;
  method: PayMethod;
  note?: string;
  /** Referral credits to use on this renewal. */
  creditIds?: string[];
  /** Offer to redeem on this renewal. */
  offerId?: string | null;
};


export function quoteMemberFor(store: WebStore, m: MemberRow): QuoteMember {
  const db = store.db;
  return {
    status: memberStatus(m, db.today),
    daysLeft: daysBetween(db.today, m.endOn),
    startOn: m.startOn,
    endOn: m.endOn,
    price: m.price,
    paidAmount: m.paidAmount,
    planName: planOf(m.planId).name,
    carried: carriedBalance(db, m.id),
  };
}

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Applies a quote to the member, records the payment and issues a receipt. Shared by Take payment and Add member. */
export function applyPayment(
  gymId: GymId,
  m: MemberRow,
  quote: Quote,
  opts: { mode: PaymentMode | 'new'; method: PayMethod; note?: string; offerId?: string | null },
): Receipt {
  const s = getStore(gymId);
  const db = s.db;
  const receiptId = `rc-${s.receipts.length + 1}-${m.id}`;
  s.snapshots.set(receiptId, {
    receiptId,
    memberId: m.id,
    before: { planId: m.planId, startOn: m.startOn, endOn: m.endOn, price: m.price, paidAmount: m.paidAmount },
    carriedBefore: carriedBalance(db, m.id),
  });

  if (quote.term) {
    m.planId = quote.term.planId as MembershipPlanId;
    m.startOn = quote.term.startOn;
    m.endOn = quote.term.endOn;
    m.price = quote.term.price;
    m.paidAmount = quote.toTerm;
  } else {
    m.paidAmount += quote.toTerm;
  }
  const carriedAfter = quote.carriedBefore - quote.toCarried;
  if (carriedAfter > 0) s.carried.set(m.id, carriedAfter);
  else s.carried.delete(m.id);

  let paymentId: string | null = null;
  if (quote.paid > 0) {
    paymentId = `p${db.payments.length + 1}-${m.id}`;
    db.payments.push({ id: paymentId, memberId: m.id, amount: quote.paid, paidOn: db.today, planId: m.planId, method: opts.method });
  }

  const receipt: Receipt = {
    id: receiptId,
    number: nextReceiptNumber(s, db.today),
    issuedOn: db.today,
    issuedAt: nowTime(),
    kind: 'membership',
    purpose: opts.mode === 'new' ? 'new' : opts.mode,
    memberId: m.id,
    customerName: `${m.firstName} ${m.lastName}`,
    customerPhone: m.phone,
    lines: quote.lines,
    total: quote.total,
    paid: quote.paid,
    method: opts.method,
    balanceAfter: quote.balanceAfter,
    note: opts.note?.trim() ?? '',
    receivedBy: getOwnerProfile(gymId).name,
    paymentId,
    voided: false,
    imported: false,
    taxLines: [],
    offerId: opts.offerId ?? null,
  };
  s.receipts.push(receipt);
  referralOnPayment(gymId, m.id, quote.paid);
  return receipt;
}

export async function takePayment(gymId: GymId, input: TakePaymentInput): Promise<Receipt> {
  if (isSupabase()) {
    // The server recomputes this same quote from the database and writes it in one transaction.
    const { receiptId } = await remote.recordPayment(gymId, 'take', input);
    markSnapshotStale(gymId);
    return remote.fetchReceipt(receiptId!);
  }
  await latency(350);
  const s = getStore(gymId);
  const m = s.db.members.find((x) => x.id === input.memberId);
  if (!m) throw new Error('Member not found');
  const planId = input.planId ?? m.planId;
  const plan = planOf(planId);
  const credits = input.mode === 'renew' ? s.credits.filter((c) => c.memberId === m.id && !c.usedOnReceipt && input.creditIds?.includes(c.id)) : [];
  const credit = creditAdjustments(credits, plan.price);
  const offer = input.mode === 'renew' && input.offerId ? validateOfferUse(gymId, input.offerId, { planId, kind: 'renew' }) : null;
  const fromOffer = offer ? offerAdjustment(offer, plan.price) : { discounts: [], extraDays: [] };
  const adj = { discounts: [...fromOffer.discounts, ...credit.discounts], extraDays: [...fromOffer.extraDays, ...credit.extraDays] };
  const quote = quotePayment({
    mode: input.mode,
    today: s.db.today,
    member: quoteMemberFor(s, m),
    plan: input.mode === 'renew' ? plan : undefined,
    startOn: input.startOn,
    amount: input.amount,
    discounts: adj.discounts,
    extraDays: adj.extraDays,
  });
  if (quote.total === 0 && input.mode === 'balance') throw new Error('Nothing to pay');
  const receipt = applyPayment(gymId, m, quote, { mode: input.mode, method: input.method, note: input.note, offerId: offer?.id ?? null });
  for (const c of credits) c.usedOnReceipt = receipt.id;
  return receipt;
}

/** The newest non-void receipt for a member that this session issued (imported history can't be voided). */
function latestVoidable(s: WebStore, memberId: string): Receipt | undefined {
  const mine = s.receipts.filter((r) => r.memberId === memberId && !r.voided && r.kind === 'membership');
  const last = mine[mine.length - 1];
  return last && s.snapshots.has(last.id) ? last : undefined;
}

export function canVoid(gymId: GymId, receipt: Receipt): boolean {
  if (!receipt.memberId || receipt.voided) return false;
  return latestVoidable(getStore(gymId), receipt.memberId)?.id === receipt.id;
}

/** Undo a payment: restore the member's previous term and balance and drop the payment. The receipt stays, marked void. */
export async function voidPayment(gymId: GymId, receiptId: string): Promise<Receipt> {
  if (isSupabase()) {
    await remote.voidPayment(receiptId);
    markSnapshotStale(gymId);
    return remote.fetchReceipt(receiptId);
  }
  await latency(300);
  const s = getStore(gymId);
  const r = s.receipts.find((x) => x.id === receiptId);
  if (!r || !r.memberId) throw new Error('Receipt not found');
  if (!canVoid(gymId, r)) throw new Error('Only the latest payment for a member can be voided');
  const snap = s.snapshots.get(r.id)!;
  const m = s.db.members.find((x) => x.id === r.memberId)!;
  Object.assign(m, snap.before);
  if (snap.carriedBefore > 0) s.carried.set(m.id, snap.carriedBefore);
  else s.carried.delete(m.id);
  if (r.paymentId) {
    const i = s.db.payments.findIndex((p) => p.id === r.paymentId);
    if (i >= 0) s.db.payments.splice(i, 1);
  }
  r.voided = true;
  s.snapshots.delete(r.id);
  for (const c of s.credits) if (c.usedOnReceipt === r.id) c.usedOnReceipt = null;
  return r;
}

/** Name and contact printed on receipts: from the loaded gym (backend) or the demo fixture. */
export function gymInfo(gymId: GymId, s: WebStore): ReceiptView['gym'] {
  if (s.gym) return { name: s.gym.name, address: s.gym.address, phone: s.gym.phone, monogram: s.gym.monogram };
  const g = demoGym(gymId);
  return { name: g?.name ?? 'Gym', address: g?.contact.address ?? '', phone: g?.contact.phone ?? '', monogram: g?.logo.monogram ?? 'G' };
}

export type ReceiptView = Receipt & { canVoid: boolean; gym: { name: string; address: string; phone: string; monogram: string } };

/** A receipt by its public link id: the unguessable token (backend) or the receipt id (demo). No login needed. */
export async function getPublicReceipt(gymId: GymId, token: string): Promise<ReceiptView | null> {
  if (isSupabase()) {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
    return remote.getPublicReceipt(token);
  }
  return getReceipt(gymId, token);
}

export async function getReceipt(gymId: GymId, id: string): Promise<ReceiptView | null> {
  await ready(gymId);
  await latency(200);
  const s = getStore(gymId);
  const r = s.receipts.find((x) => x.id === id);
  if (!r) return null;
  return { ...r, canVoid: canVoid(gymId, r), gym: gymInfo(gymId, s) };
}

export async function listReceipts(gymId: GymId): Promise<{ today: string; rows: Receipt[] }> {
  await ready(gymId);
  await latency(300);
  const s = getStore(gymId);
  return { today: s.db.today, rows: [...s.receipts].reverse() };
}

export async function getMemberPaymentContext(gymId: GymId, memberId: string) {
  await ready(gymId);
  await latency(150);
  const s = getStore(gymId);
  const m = s.db.members.find((x) => x.id === memberId);
  if (!m) return null;
  return {
    today: s.db.today,
    member: quoteMemberFor(s, m),
    credits: s.credits.filter((c) => c.memberId === m.id && !c.usedOnReceipt),
    offers: liveOffers(gymId),
    planId: m.planId,
    currentPlan: planOf(m.planId),
    name: `${m.firstName} ${m.lastName}`,
    firstName: m.firstName,
    phone: m.phone,
  };
}

export async function getReceiptSettings(gymId: GymId) {
  await ready(gymId);
  const s = getStore(gymId);
  return { ...s.settings, nextNumber: `${s.settings.receiptPrefix}/${financialYear(s.db.today)}/${String((s.receiptCounters.get(financialYear(s.db.today)) ?? 0) + 1).padStart(4, '0')}` };
}
