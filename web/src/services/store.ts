/**
 * Web-only collections that sit beside the shared mock DB (which stays identical to mobile).
 * One store per gym per day, created lazily next to `getDb`. In-memory: resets on reload.
 * TODO: each collection becomes a Supabase table.
 */
import { demoGym } from '@shared/config/gyms';
import { getDb, planOf, type MemberRow, type MembershipPlan, type MockDb } from '@shared/services/mock/db';

import { loadedStore } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { LeadFormConfig } from './lead-form-service';

import type { OfferLike } from '@/lib/offers';
import { financialYear, type QuoteLine } from '@/lib/payment-quote';

export type PayMethod = 'UPI' | 'Cash' | 'Card';

export type Receipt = {
  id: string;
  /** e.g. IP/26-27/0042 */
  number: string;
  issuedOn: string;
  /** Local time HH:MM, or null for imported history. */
  issuedAt: string | null;
  kind: 'membership' | 'store';
  purpose: 'new' | 'renew' | 'balance' | 'sale';
  /** Store sale behind this receipt. */
  saleId?: string | null;
  /** Store sale added to the member's balance instead of paid. */
  onAccount?: boolean;
  memberId: string | null;
  customerName: string;
  customerPhone: string;
  lines: QuoteLine[];
  total: number;
  paid: number;
  method: PayMethod;
  /** Still owed after this receipt; null for imported history where it isn't known. */
  balanceAfter: number | null;
  note: string;
  receivedBy: string;
  paymentId: string | null;
  voided: boolean;
  imported: boolean;
  /** GST is designed in but off: lines here only when the gym enables GST. */
  taxLines: { label: string; amount: number }[];
  /** Offer redeemed on this receipt, if any. */
  offerId?: string | null;
  /** Unguessable id for the public link (backend only; the demo links by id). */
  publicToken?: string;
};

export type Offer = OfferLike & { message: string; createdOn: string };
export type OfferSend = { offerId: string; targetKind: 'member' | 'inquiry'; targetId: string; sentOn: string };

/** What a payment changed, so the latest one per member can be voided cleanly. */
export type PaymentSnapshot = {
  receiptId: string;
  memberId: string;
  before: Pick<MemberRow, 'planId' | 'startOn' | 'endOn' | 'price' | 'paidAmount'>;
  carriedBefore: number;
};

export type GymSettings = { receiptPrefix: string; gstEnabled: boolean };

/** Extra inquiry details the shared InquiryRow doesn't carry (lead form, referrals, read state). */
export type InquiryMeta = {
  via: 'form' | 'manual';
  channel: string | null;
  /** "New from form" until the owner opens it. */
  unread: boolean;
  values: Partial<Record<string, string>>;
  refCode: string | null;
  duplicateOf: { kind: 'member' | 'inquiry'; id: string; name: string } | null;
};

export type ReferralStatus = 'lead' | 'joined' | 'ready' | 'rewarded' | 'declined';
export type RewardChoice =
  | { type: 'days'; days: number }
  | { type: 'amount'; amount: number }
  | { type: 'percent'; percent: number }
  | { type: 'none' };

export type Referral = {
  id: string;
  referrerId: string;
  referredName: string;
  referredPhone: string;
  inquiryId: string | null;
  memberId: string | null;
  createdOn: string;
  status: ReferralStatus;
  via: 'form' | 'inquiry' | 'member';
  reward: (RewardChoice & { on: string; note: string; appliedNow: boolean }) | null;
};

/** A reward waiting to be used on the member's next renewal (or days already added). */
export type MemberCredit = {
  id: string;
  memberId: string;
  kind: 'days' | 'amount' | 'percent';
  value: number;
  label: string;
  referralId: string | null;
  usedOnReceipt: string | null;
};

export type ProductCategory = 'Supplements' | 'Snacks' | 'Drinks' | 'Merchandise' | 'Other';
export type Product = {
  id: string;
  name: string;
  category: ProductCategory;
  unit: string;
  price: number;
  /** Purchase cost per unit, for margin; null when unknown. */
  cost: number | null;
  /** Warn when stock falls to this level. */
  lowAt: number;
  active: boolean;
  createdOn: string;
};
export type StockMove = {
  id: string;
  productId: string;
  kind: 'restock' | 'sale' | 'adjust';
  /** Signed: + in, − out. */
  qty: number;
  on: string;
  unitCost?: number | null;
  supplier?: string;
  reason?: string;
  saleId?: string;
};
export type SaleLine = { productId: string; name: string; unit: string; qty: number; price: number; cost: number | null };
export type Sale = {
  id: string;
  on: string;
  at: string | null;
  lines: SaleLine[];
  memberId: string | null;
  customerName: string;
  customerPhone: string;
  discount: number;
  total: number;
  method: PayMethod;
  /** Added to the member's balance instead of paid now. */
  onAccount: boolean;
  receiptId: string;
};

export type WebStore = {
  db: MockDb;
  settings: GymSettings;
  receipts: Receipt[];
  /** Next receipt number per financial year label. */
  receiptCounters: Map<string, number>;
  /** Owed from earlier terms, per member. */
  carried: Map<string, number>;
  snapshots: Map<string, PaymentSnapshot>;
  inquiryMeta: Map<string, InquiryMeta>;
  referrals: Referral[];
  credits: MemberCredit[];
  /** The owner's last reward choice, to prefill the next one. */
  lastReward: RewardChoice | null;
  offers: Offer[];
  offerSends: OfferSend[];
  products: Product[];
  stockMoves: StockMove[];
  sales: Sale[];
  /** Hook for features that react to a new lead (referrals attach the referrer). */
  onLeadIngested?: (inquiryId: string, meta: InquiryMeta) => void;
  /** Hook for a manually added inquiry (referrals attach the chosen referrer). */
  onInquiryCreated?: (inquiryId: string, referrerId: string | null) => void;
  // Set only on snapshots loaded from the backend (src/data/supabase-source.ts):
  /** The gym's database id (the app keys gyms by slug). */
  gymUuid?: string;
  /** Plans on sale now, in display order. */
  planOptions?: MembershipPlan[];
  leadForm?: LeadFormConfig | null;
  leadViews?: number;
  gym?: { name: string; shortName: string; address: string; phone: string; monogram: string };
  /** Member ids booked per event. */
  eventBookings?: Map<string, string[]>;
};

const stores = new Map<string, WebStore>();

const prefixFor = (gymId: string) => (demoGym(gymId)?.logo.monogram ?? 'GYM').toUpperCase();

export function nextReceiptNumber(s: WebStore, onDate: string): string {
  const fy = financialYear(onDate);
  const n = (s.receiptCounters.get(fy) ?? 0) + 1;
  s.receiptCounters.set(fy, n);
  return `${s.settings.receiptPrefix}/${fy}/${String(n).padStart(4, '0')}`;
}

function build(gymId: string, db: MockDb): WebStore {
  const s: WebStore = {
    db,
    settings: { receiptPrefix: prefixFor(gymId), gstEnabled: false },
    receipts: [],
    receiptCounters: new Map(),
    carried: new Map(),
    snapshots: new Map(),
    inquiryMeta: new Map(),
    referrals: [],
    credits: [],
    lastReward: null,
    offers: [],
    offerSends: [],
    products: [],
    stockMoves: [],
    sales: [],
  };
  // Every historic payment gets a receipt so the ledger is complete from day one.
  const names = new Map(db.members.map((m) => [m.id, m]));
  const sorted = [...db.payments].sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.id.localeCompare(b.id));
  for (const p of sorted) {
    const m = names.get(p.memberId);
    s.receipts.push({
      id: `r-${p.id}`,
      number: nextReceiptNumber(s, p.paidOn),
      issuedOn: p.paidOn,
      issuedAt: null,
      kind: 'membership',
      purpose: 'renew',
      memberId: p.memberId,
      customerName: m ? `${m.firstName} ${m.lastName}` : 'Member',
      customerPhone: m?.phone ?? '',
      lines: [{ kind: 'term', label: `${planOf(p.planId).name} membership`, amount: p.amount }],
      total: p.amount,
      paid: p.amount,
      method: p.method,
      balanceAfter: null,
      note: '',
      receivedBy: 'Front desk',
      paymentId: p.id,
      voided: false,
      imported: true,
      taxLines: [],
    });
  }
  seedHooks.forEach((h) => h(s, gymId));
  return s;
}

type SeedHook = (s: WebStore, gymId: string) => void;
const seedHooks: SeedHook[] = [];
/** Features register their seed data and listeners here (keeps this module free of feature imports). */
export function onStoreBuilt(hook: SeedHook) {
  seedHooks.push(hook);
}

/** The store for a gym, tied to the same day's mock DB instance. */
export function getStore(gymId: string): WebStore {
  if (isSupabase()) {
    // Loaded by `ready(gymId)` at the top of every service call.
    const loaded = loadedStore(gymId);
    if (!loaded) throw new Error(`Data for "${gymId}" is not loaded yet`);
    return loaded;
  }
  const db = getDb(gymId);
  const key = `${gymId}:${db.today}`;
  let s = stores.get(key);
  if (!s || s.db !== db) {
    s = build(gymId, db);
    stores.set(key, s);
  }
  return s;
}
