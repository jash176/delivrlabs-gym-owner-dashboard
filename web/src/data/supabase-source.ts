/**
 * Loads one gym's data from Supabase into the same shapes as the demo's `MockDb` + `WebStore`,
 * so every calculation in services/ (derive, balances, member-stats, finance, payment-quote) runs
 * unchanged. Attendance comes from a SQL window (last 13 weeks) instead of the raw table.
 */
import { toISODate } from '@shared/lib/format';
import { registerPlans, startOfToday, type MemberRow, type MembershipPlan, type MockDb } from '@shared/services/mock/db';

import { addDaysISO } from '@/lib/dates';
import type { LeadFormConfig } from '@/services/lead-form-service';
import type {
  InquiryMeta,
  MemberCredit,
  Offer,
  OfferSend,
  PaymentSnapshot,
  Product,
  Receipt,
  Referral,
  RewardChoice,
  Sale,
  StockMove,
  WebStore,
} from '@/services/store';

import type { Database } from './database.types';
import { must, supabase } from './supabase-client';

const PAGE = 1000;

/** Reads every row of a query, a page at a time (PostgREST caps a response at 1000 rows). */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = must(await page(from, from + PAGE - 1)) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Gym uuid by slug (cached). Throws "not available" for unknown or suspended gyms. */
const ids = new Map<string, string>();
export async function gymUuid(slug: string): Promise<string> {
  const hit = ids.get(slug);
  if (hit) return hit;
  const row = must(await supabase().from('gym_public_config').select('id, status').eq('slug', slug).maybeSingle());
  if (!row?.id || row.status !== 'active') throw new Error('This gym isn’t available');
  ids.set(slug, row.id);
  return row.id;
}

type ReceiptRow = Database['public']['Tables']['receipts']['Row'];

export const toReceipt = (r: ReceiptRow): Receipt => ({
  id: r.id,
  number: r.number,
  issuedOn: r.issued_on,
  issuedAt: r.issued_at,
  kind: r.kind as Receipt['kind'],
  purpose: r.purpose as Receipt['purpose'],
  saleId: r.sale_id,
  onAccount: r.on_account,
  memberId: r.member_id,
  customerName: r.customer_name,
  customerPhone: r.customer_phone,
  lines: r.lines as Receipt['lines'],
  total: r.total,
  paid: r.paid,
  method: r.method as Receipt['method'],
  balanceAfter: r.balance_after,
  note: r.note,
  receivedBy: r.received_by,
  paymentId: r.payment_id,
  voided: r.voided,
  imported: r.imported,
  taxLines: r.tax_lines as Receipt['taxLines'],
  offerId: r.offer_id,
  publicToken: r.public_token,
});

export async function loadSnapshot(slug: string): Promise<WebStore> {
  const db = supabase();
  const gym = await gymUuid(slug);
  const today = toISODate(startOfToday());
  const since13m = addDaysISO(today, -395);
  const since13w = addDaysISO(today, -91);

  const [
    gymRow,
    plans,
    members,
    balances,
    payments,
    receipts,
    counters,
    snaps,
    attendance,
    inquiries,
    events,
    reminders,
    referrals,
    credits,
    offers,
    sends,
    products,
    moves,
    sales,
    leadForm,
    views,
    bookings,
  ] = await Promise.all([
    db.from("gyms").select("receipt_prefix, gst_enabled, last_reward, name, short_name, monogram, contact").eq("id", gym).single().then((r) => must(r)!),
    all((a, b) => db.from('membership_plans').select('*').eq('gym_id', gym).order('sort').range(a, b)),
    all((a, b) => db.from('members').select('*').eq('gym_id', gym).order('code').range(a, b)),
    all((a, b) => db.from('member_balances').select('member_id, carried').eq('gym_id', gym).range(a, b)),
    all((a, b) => db.from('payments').select('*').eq('gym_id', gym).gte('paid_on', since13m).order('created_at').range(a, b)),
    all((a, b) => db.from('receipts').select('*').eq('gym_id', gym).gte('issued_on', since13m).order('seq').range(a, b)),
    all((a, b) => db.from('receipt_counters').select('financial_year, last_number').eq('gym_id', gym).range(a, b)),
    all((a, b) => db.from('payment_snapshots').select('*').eq('gym_id', gym).range(a, b)),
    db.rpc('attendance_window', { p_gym_id: gym, p_since: since13w }).then(must),
    all((a, b) => db.from('inquiries').select('*').eq('gym_id', gym).order('created_at').range(a, b)),
    all((a, b) => db.from('events').select('*').eq('gym_id', gym).order('date').range(a, b)),
    all((a, b) => db.from('reminders_log').select('*').eq('gym_id', gym).gte('sent_on', since13m).order('created_at').range(a, b)),
    all((a, b) => db.from('referrals').select('*').eq('gym_id', gym).order('seq').range(a, b)),
    all((a, b) => db.from('member_credits').select('*').eq('gym_id', gym).range(a, b)),
    all((a, b) => db.from('offers').select('*').eq('gym_id', gym).order('seq').range(a, b)),
    all((a, b) => db.from('offer_sends').select('*').eq('gym_id', gym).order('id').range(a, b)),
    all((a, b) => db.from('products').select('*').eq('gym_id', gym).order('seq').range(a, b)),
    all((a, b) => db.from('stock_moves').select('*').eq('gym_id', gym).order('seq').range(a, b)),
    all((a, b) => db.from('sales').select('*').eq('gym_id', gym).gte('on', since13m).order('seq').range(a, b)),
    db.from('lead_forms').select('config').eq('gym_id', gym).maybeSingle().then(must),
    all((a, b) => db.from('lead_form_views').select('count').eq('gym_id', gym).range(a, b)),
    all((a, b) => db.from('event_bookings').select('event_id, member_id').eq('gym_id', gym).range(a, b)),
  ]);
  const eventBookings = new Map<string, string[]>();
  for (const b of bookings) eventBookings.set(b.event_id, [...(eventBookings.get(b.event_id) ?? []), b.member_id]);

  const planList: MembershipPlan[] = plans.map((p) => ({ id: p.id, name: p.name, months: p.months, price: p.price }));
  registerPlans(planList);

  const memberRows: MemberRow[] = members.map((m) => ({
    id: m.id,
    code: m.code,
    referralCode: m.referral_code,
    firstName: m.first_name,
    lastName: m.last_name,
    gender: m.gender as MemberRow['gender'],
    phone: m.phone,
    joinedOn: m.joined_on,
    birthday: m.birthday,
    planId: m.plan_id,
    startOn: m.start_on,
    endOn: m.end_on,
    price: m.price,
    paidAmount: m.paid_amount,
    weeklyFrequency: m.weekly_frequency,
  }));

  const inquiryMeta = new Map<string, InquiryMeta>();
  for (const q of inquiries)
    inquiryMeta.set(q.id, {
      via: q.via as InquiryMeta['via'],
      channel: q.channel,
      unread: q.unread,
      values: (q.values ?? {}) as InquiryMeta['values'],
      refCode: q.ref_code,
      duplicateOf: (q.duplicate_of as InquiryMeta['duplicateOf']) ?? null,
    });

  const mockDb: MockDb = {
    gymId: slug,
    today,
    members: memberRows,
    payments: payments.map((p) => ({ id: p.id, memberId: p.member_id, amount: p.amount, paidOn: p.paid_on, planId: p.plan_id, method: p.method as 'UPI' })),
    attendance: (attendance as [string, string, number, 'desk' | 'import'][]).map(([memberId, date, hour, source]) => ({ memberId, date, hour, source })),
    inquiries: inquiries.map((q) => ({
      id: q.id,
      name: q.name,
      phone: q.phone,
      source: q.source as MockDb['inquiries'][number]['source'],
      interest: q.interest,
      createdOn: q.created_on,
      followUpOn: q.follow_up_on,
      status: q.status as MockDb['inquiries'][number]['status'],
    })),
    events: events.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind as MockDb['events'][number]['kind'],
      date: e.date,
      startHour: e.start_hour,
      startMinute: e.start_minute,
      durationMins: e.duration_mins,
      capacity: e.capacity,
      registered: e.registered,
      host: e.host,
      location: e.location,
    })),
    reminders: reminders.map((r) => ({ id: r.id, memberId: r.member_id, kind: r.kind as 'due', sentOn: r.sent_on, channel: r.channel as 'WhatsApp' })),
    meId: '',
    plans: planList,
  };

  const store: WebStore = {
    db: mockDb,
    settings: { receiptPrefix: gymRow.receipt_prefix, gstEnabled: gymRow.gst_enabled },
    receipts: receipts.map(toReceipt),
    receiptCounters: new Map(counters.map((c) => [c.financial_year, c.last_number])),
    carried: new Map(balances.map((b) => [b.member_id, b.carried])),
    snapshots: new Map(
      snaps.map((s): [string, PaymentSnapshot] => [
        s.receipt_id,
        { receiptId: s.receipt_id, memberId: s.member_id, before: s.before as PaymentSnapshot['before'], carriedBefore: s.carried_before },
      ]),
    ),
    inquiryMeta,
    referrals: referrals.map(
      (r): Referral => ({
        id: r.id,
        referrerId: r.referrer_id,
        referredName: r.referred_name,
        referredPhone: r.referred_phone,
        inquiryId: r.inquiry_id,
        memberId: r.member_id,
        createdOn: r.created_on,
        status: r.status as Referral['status'],
        via: r.via as Referral['via'],
        reward: (r.reward as Referral['reward']) ?? null,
      }),
    ),
    credits: credits.map(
      (c): MemberCredit => ({
        id: c.id,
        memberId: c.member_id,
        kind: c.kind as MemberCredit['kind'],
        value: c.value,
        label: c.label,
        referralId: c.referral_id,
        usedOnReceipt: c.used_on_receipt,
      }),
    ),
    lastReward: (gymRow.last_reward as RewardChoice | null) ?? null,
    offers: offers.map(
      (o): Offer => ({
        id: o.id,
        title: o.title,
        type: o.type as Offer['type'],
        value: o.value,
        plans: o.plans,
        forNew: o.for_new,
        forRenewals: o.for_renewals,
        validFrom: o.valid_from,
        validTo: o.valid_to,
        code: o.code,
        maxRedemptions: o.max_redemptions,
        message: o.message,
        createdOn: o.created_on,
      }),
    ),
    offerSends: sends.map((x): OfferSend => ({ offerId: x.offer_id, targetKind: x.target_kind as OfferSend['targetKind'], targetId: x.target_id, sentOn: x.sent_on })),
    products: products.map(
      (p): Product => ({
        id: p.id,
        name: p.name,
        category: p.category as Product['category'],
        unit: p.unit,
        price: p.price,
        cost: p.cost,
        lowAt: p.low_at,
        active: p.active,
        createdOn: p.created_on,
      }),
    ),
    stockMoves: moves.map(
      (m): StockMove => ({
        id: m.id,
        productId: m.product_id,
        kind: m.kind as StockMove['kind'],
        qty: m.qty,
        on: m.on,
        unitCost: m.unit_cost,
        supplier: m.supplier ?? undefined,
        reason: m.reason ?? undefined,
        saleId: m.sale_id ?? undefined,
      }),
    ),
    sales: sales.map(
      (x): Sale => ({
        id: x.id,
        on: x.on,
        at: x.at,
        lines: x.lines as Sale['lines'],
        memberId: x.member_id,
        customerName: x.customer_name,
        customerPhone: x.customer_phone,
        discount: x.discount,
        total: x.total,
        method: x.method as Sale['method'],
        onAccount: x.on_account,
        receiptId: x.receipt_id ?? '',
      }),
    ),
    gymUuid: gym,
    eventBookings,
    gym: {
      name: gymRow.name,
      shortName: gymRow.short_name,
      monogram: gymRow.monogram,
      address: (gymRow.contact as { address?: string } | null)?.address ?? '',
      phone: (gymRow.contact as { phone?: string } | null)?.phone ?? '',
    },
    planOptions: plans.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, months: p.months, price: p.price })),
    leadForm: (leadForm?.config as LeadFormConfig | undefined) ?? null,
    leadViews: views.reduce((t, v) => t + v.count, 0),
  };
  return store;
}
