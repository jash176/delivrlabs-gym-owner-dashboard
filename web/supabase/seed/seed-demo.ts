/**
 * Seeds the three demo gyms (Iron Peak, Zen Flow, Pulse) with exactly the data the in-browser
 * demo generates today (`buildDb()` + the store seed hooks), plus their staff logins and one
 * platform admin. Safe to re-run: each demo gym is deleted and recreated.
 *
 *   npm run db:seed                      # local (reads keys from `supabase status`)
 *   SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run db:seed   # any other project
 *
 * Env: SEED_PASSWORD (staff, default "demo-pass-2026"), SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

import { GYMS } from '../../src/shared/config/gyms';
import type { DemoGymId as GymId } from '../../src/shared/config/gym-config.types';
import { MEMBERSHIP_PLANS, type DemoPlanId } from '../../src/shared/services/mock/db';
import { subdomainFor } from '../../src/app/resolve-gym';
import { getStore } from '../../src/services/store';
import { defaultLeadForm } from '../../src/services/lead-form-service';
import { referralCodeFor } from '../../src/services/referrals-service';
import { getOwnerProfile } from '../../src/services/owner';
// Registers the seed hooks for offers and the store.
import '../../src/services/offers-service';
import '../../src/services/store-service';
import type { Database } from '../../src/data/database.types';

function localEnv(): Record<string, string> {
  try {
    const out = execFileSync('supabase', ['status', '-o', 'env'], { cwd: new URL('..', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    return Object.fromEntries(out.split('\n').filter((l) => l.includes('=')).map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
    }));
  } catch {
    return {};
  }
}

const local = process.env.SUPABASE_URL ? {} : localEnv();
const url = process.env.SUPABASE_URL ?? local.API_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? local.SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or run `supabase start` first.');

// The well-known demo password is for a local stack only; anywhere else, passwords must be given.
const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url);
if (!isLocal && (!process.env.SEED_PASSWORD || !process.env.SEED_ADMIN_PASSWORD))
  throw new Error('Seeding a non-local database needs SEED_PASSWORD and SEED_ADMIN_PASSWORD (demo data does not belong in production).');
const PASSWORD = process.env.SEED_PASSWORD ?? 'demo-pass-2026';
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@gymadmin.test';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? PASSWORD;

const sb = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
type Tables = Database['public']['Tables'];

function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

async function insert<K extends keyof Tables>(table: K, rows: Tables[K]['Insert'][]) {
  for (let i = 0; i < rows.length; i += 500) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    must(await sb.from(table).insert(rows.slice(i, i + 500) as any), `insert ${String(table)}`);
  }
}

const allUsers = new Map<string, string>();
async function loadUsers() {
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) if (u.email) allUsers.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 200) return;
  }
}

async function ensureUser(email: string, fullName: string): Promise<string> {
  const existing = allUsers.get(email.toLowerCase());
  if (existing) {
    const { error } = await sb.auth.admin.updateUserById(existing, { password: email === ADMIN_EMAIL ? ADMIN_PASSWORD : PASSWORD });
    if (error) throw new Error(`update user: ${error.message}`);
    must(await sb.from('profiles').upsert({ user_id: existing, full_name: fullName, email }), 'profile');
    return existing;
  }
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: email === ADMIN_EMAIL ? ADMIN_PASSWORD : PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  allUsers.set(email.toLowerCase(), data.user.id);
  must(await sb.from('profiles').upsert({ user_id: data.user.id, full_name: fullName, email }), 'profile');
  return data.user.id;
}

/** Local time in India for a demo check-in on `date` at `hour`. */
const istAt = (date: string, hour: number, minute: number) => `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`;

async function seedGym(gymId: GymId) {
  const cfg = GYMS[gymId];
  const slug = subdomainFor(gymId);
  const s = getStore(gymId);
  const db = s.db;

  must(await sb.from('gyms').delete().eq('slug', slug), 'delete gym');

  const today = db.today;
  const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const gym = must(
    await sb
      .from('gyms')
      .insert({
        slug,
        name: cfg.name,
        short_name: cfg.shortName,
        monogram: cfg.logo.monogram,
        primary_color: cfg.colors.primary,
        accent_color: cfg.colors.accent,
        mode: cfg.mode,
        display_font: cfg.typography.display,
        radius: cfg.shape.radius,
        tagline: cfg.tagline,
        contact: { ...cfg.contact },
        locale: cfg.locale,
        timezone: cfg.timezone,
        currency: cfg.currency,
        plan: cfg.plan,
        feature_overrides: cfg.featureOverrides,
        receipt_prefix: s.settings.receiptPrefix,
        gst_enabled: s.settings.gstEnabled,
        subscription_started_on: today,
        subscription_ends_on: nextYear,
        member_seq: db.members.length,
        last_reward: s.lastReward,
      })
      .select('id')
      .single(),
    'insert gym',
  )!.id;

  // Plans: the four demo plans, ids → uuids.
  const planIds = new Map<string, string>();
  const planRows = (Object.keys(MEMBERSHIP_PLANS) as DemoPlanId[]).map((code, i) => {
    const id = randomUUID();
    planIds.set(code, id);
    return { id, gym_id: gym, code, name: MEMBERSHIP_PLANS[code].name, months: MEMBERSHIP_PLANS[code].months, price: MEMBERSHIP_PLANS[code].price, sort: i };
  });
  await insert('membership_plans', planRows);

  const ids = new Map<string, string>();
  const id = (demoId: string | null | undefined) => {
    if (!demoId) return null;
    let v = ids.get(demoId);
    if (!v) {
      v = randomUUID();
      ids.set(demoId, v);
    }
    return v;
  };
  const plan = (p: string) => planIds.get(p)!;

  await insert(
    'members',
    db.members.map((m) => ({
      id: id(m.id)!,
      gym_id: gym,
      code: m.id.toUpperCase(),
      referral_code: referralCodeFor(gymId, m),
      first_name: m.firstName,
      last_name: m.lastName,
      gender: m.gender,
      phone: m.phone,
      birthday: m.birthday,
      joined_on: m.joinedOn,
      plan_id: plan(m.planId),
      start_on: m.startOn,
      end_on: m.endOn,
      price: m.price,
      paid_amount: m.paidAmount,
      weekly_frequency: m.weeklyFrequency,
    })),
  );
  await insert('member_balances', [...s.carried].map(([memberId, carried]) => ({ member_id: id(memberId)!, gym_id: gym, carried })));
  await insert(
    'payments',
    db.payments.map((p) => ({ id: id(p.id)!, gym_id: gym, member_id: id(p.memberId)!, amount: p.amount, paid_on: p.paidOn, plan_id: plan(p.planId), method: p.method })),
  );

  // Offers before receipts (receipts reference them), sales before receipts (store receipts point at sales).
  await insert(
    'offers',
    s.offers.map((o) => ({
      id: id(o.id)!,
      gym_id: gym,
      title: o.title,
      type: o.type,
      value: o.value,
      plans: o.plans.map(plan),
      for_new: o.forNew,
      for_renewals: o.forRenewals,
      valid_from: o.validFrom,
      valid_to: o.validTo,
      code: o.code,
      max_redemptions: o.maxRedemptions,
      message: o.message,
      created_on: o.createdOn,
    })),
  );
  await insert(
    'products',
    s.products.map((p) => ({ id: id(p.id)!, gym_id: gym, name: p.name, category: p.category, unit: p.unit, price: p.price, cost: p.cost, low_at: p.lowAt, active: p.active, created_on: p.createdOn })),
  );
  await insert(
    'sales',
    s.sales.map((x) => ({
      id: id(x.id)!,
      gym_id: gym,
      on: x.on,
      at: x.at,
      lines: x.lines.map((l) => ({ ...l, productId: id(l.productId) })),
      member_id: id(x.memberId),
      customer_name: x.customerName,
      customer_phone: x.customerPhone,
      discount: x.discount,
      total: x.total,
      method: x.method,
      on_account: x.onAccount,
      receipt_id: id(x.receiptId),
    })),
  );
  await insert(
    'stock_moves',
    s.stockMoves.map((m) => ({
      gym_id: gym,
      product_id: id(m.productId)!,
      kind: m.kind,
      qty: m.qty,
      on: m.on,
      unit_cost: m.unitCost ?? null,
      supplier: m.supplier ?? null,
      reason: m.reason ?? null,
      sale_id: id(m.saleId),
    })),
  );
  await insert(
    'receipts',
    s.receipts.map((r) => ({
      id: id(r.id)!,
      gym_id: gym,
      number: r.number,
      issued_on: r.issuedOn,
      issued_at: r.issuedAt,
      kind: r.kind,
      purpose: r.purpose,
      sale_id: id(r.saleId),
      on_account: r.onAccount ?? false,
      member_id: id(r.memberId),
      customer_name: r.customerName,
      customer_phone: r.customerPhone,
      lines: r.lines,
      total: r.total,
      paid: r.paid,
      method: r.method,
      balance_after: r.balanceAfter,
      note: r.note,
      received_by: r.receivedBy,
      payment_id: id(r.paymentId),
      voided: r.voided,
      imported: r.imported,
      tax_lines: r.taxLines,
      offer_id: id(r.offerId),
    })),
  );
  await insert('receipt_counters', [...s.receiptCounters].map(([fy, n]) => ({ gym_id: gym, financial_year: fy, last_number: n })));

  let minute = 0;
  await insert(
    'check_ins',
    db.attendance.map((a) => ({ gym_id: gym, member_id: id(a.memberId)!, checked_in_at: istAt(a.date, a.hour, (minute = (minute + 17) % 60)), source: 'import' })),
  );

  await insert(
    'inquiries',
    db.inquiries.map((q) => {
      const meta = s.inquiryMeta.get(q.id);
      return {
        id: id(q.id)!,
        gym_id: gym,
        name: q.name,
        phone: q.phone,
        source: q.source,
        interest: q.interest,
        created_on: q.createdOn,
        follow_up_on: q.followUpOn,
        status: q.status,
        via: meta?.via ?? 'manual',
        channel: meta?.channel ?? null,
        unread: meta?.unread ?? false,
        values: meta?.values ?? {},
        ref_code: meta?.refCode ?? null,
        duplicate_of: meta?.duplicateOf ? { ...meta.duplicateOf, id: id(meta.duplicateOf.id) } : null,
      };
    }),
  );
  await insert('lead_forms', [{ gym_id: gym, config: defaultLeadForm(gymId) }]);

  await insert(
    'referrals',
    s.referrals.map((r) => ({
      id: id(r.id)!,
      gym_id: gym,
      referrer_id: id(r.referrerId)!,
      referred_name: r.referredName,
      referred_phone: r.referredPhone,
      inquiry_id: id(r.inquiryId),
      member_id: id(r.memberId),
      created_on: r.createdOn,
      status: r.status,
      via: r.via,
      reward: r.reward,
    })),
  );
  await insert(
    'member_credits',
    s.credits.map((c) => ({ gym_id: gym, member_id: id(c.memberId)!, kind: c.kind, value: c.value, label: c.label, referral_id: id(c.referralId), used_on_receipt: id(c.usedOnReceipt) })),
  );
  await insert(
    'offer_sends',
    s.offerSends.map((x) => ({ gym_id: gym, offer_id: id(x.offerId)!, target_kind: x.targetKind, target_id: id(x.targetId)!, sent_on: x.sentOn })),
  );
  await insert(
    'events',
    db.events.map((e) => ({
      gym_id: gym,
      title: e.title,
      kind: e.kind,
      date: e.date,
      start_hour: e.startHour,
      start_minute: e.startMinute,
      duration_mins: e.durationMins,
      capacity: e.capacity,
      registered: e.registered,
      host: e.host,
      location: e.location,
    })),
  );
  await insert(
    'reminders_log',
    db.reminders.map((r) => ({ gym_id: gym, member_id: id(r.memberId)!, kind: r.kind, sent_on: r.sentOn, channel: r.channel })),
  );

  // Staff: the demo owner and a front-desk login.
  const owner = getOwnerProfile(gymId);
  const ownerId = await ensureUser(owner.email, owner.name);
  const deskEmail = `frontdesk@${owner.email.split('@')[1]}`;
  const deskId = await ensureUser(deskEmail, 'Front Desk');
  await insert('gym_staff', [
    { gym_id: gym, user_id: ownerId, role: 'owner' },
    { gym_id: gym, user_id: deskId, role: 'front_desk' },
  ]);

  console.log(
    `  ${cfg.name.padEnd(20)} ${slug.padEnd(10)} ${db.members.length} members · ${db.payments.length} payments · ${s.receipts.length} receipts · ${db.attendance.length} check-ins · owner ${owner.email} · desk ${deskEmail}`,
  );
}

async function main() {
  console.log(`Seeding ${url}`);
  await loadUsers();
  for (const gymId of Object.keys(GYMS) as GymId[]) await seedGym(gymId);
  const adminId = await ensureUser(ADMIN_EMAIL, 'Platform Admin');
  must(await sb.from('platform_admins').upsert({ user_id: adminId }), 'platform admin');
  console.log(`  Platform admin: ${ADMIN_EMAIL}`);
  console.log(`  Staff password: ${process.env.SEED_PASSWORD ? '(from SEED_PASSWORD)' : PASSWORD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
