/**
 * Database guarantees, checked against a real Supabase: tenant isolation (RLS), atomic receipt
 * numbering under concurrency, the check-in cooldown, role limits and the public endpoints.
 */
import { execFileSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

import type { Database } from './database.types';

function env(): Record<string, string> {
  if (process.env.SUPABASE_URL) return { API_URL: process.env.SUPABASE_URL, ANON_KEY: process.env.SUPABASE_ANON_KEY!, SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY! };
  const out = execFileSync('supabase', ['status', '-o', 'env'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  return Object.fromEntries(out.split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]));
}

const E = env();
const PASSWORD = process.env.SEED_PASSWORD ?? 'demo-pass-2026';
const service = createClient<Database>(E.API_URL, E.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function signIn(email: string): Promise<SupabaseClient<Database>> {
  const c = createClient<Database>(E.API_URL, E.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email}: ${error.message} (run npm run db:seed)`);
  return c;
}

const gymId = async (slug: string) => (await service.from('gyms').select('id').eq('slug', slug).single()).data!.id;

let owner: SupabaseClient<Database>;
let desk: SupabaseClient<Database>;
let ironPeak: string;
let zenFlow: string;

beforeAll(async () => {
  owner = await signIn('rohit@ironpeak.fit');
  desk = await signIn('frontdesk@ironpeak.fit');
  ironPeak = await gymId('ironpeak');
  zenFlow = await gymId('zenflow');
});

describe('row-level security', () => {
  it("Iron Peak's owner sees only Iron Peak", async () => {
    for (const table of ['members', 'payments', 'receipts', 'inquiries', 'products', 'referrals'] as const) {
      const own = await owner.from(table).select('id', { count: 'exact', head: true }).eq('gym_id', ironPeak);
      const other = await owner.from(table).select('id', { count: 'exact', head: true }).eq('gym_id', zenFlow);
      expect(own.count, `${table} own`).toBeGreaterThan(0);
      expect(other.count, `${table} other gym`).toBe(0);
    }
    const gyms = await owner.from('gyms').select('slug');
    expect(gyms.data?.map((g) => g.slug)).toEqual(['ironpeak']);
  });

  it("can't call another gym's functions or write money tables directly", async () => {
    expect((await owner.rpc('attendance_window', { p_gym_id: zenFlow, p_since: '2026-01-01' })).error?.message).toMatch(/access/);
    const zfMember = (await service.from('members').select('id, plan_id').eq('gym_id', zenFlow).limit(1).single()).data!;
    expect((await owner.rpc('check_in', { p_member_id: zfMember.id })).error?.message).toMatch(/access/);
    const direct = await owner.from('payments').insert({ gym_id: ironPeak, member_id: zfMember.id, amount: 1, paid_on: '2026-12-24', plan_id: zfMember.plan_id, method: 'UPI' });
    expect(direct.error).toBeTruthy();
    expect((await owner.rpc('apply_payment', { p: {} })).error?.message).toMatch(/permission denied/);
  });

  it('anonymous visitors see branding but no data', async () => {
    const anon = createClient<Database>(E.API_URL, E.ANON_KEY, { auth: { persistSession: false } });
    expect((await anon.from('gym_public_config').select('slug')).data?.length).toBeGreaterThanOrEqual(3);
    expect((await anon.from('members').select('id')).data ?? []).toEqual([]);
    expect((await anon.rpc('get_lead_form', { p_slug: 'ironpeak' })).data).toBeTruthy();
  });
});

describe('front desk', () => {
  it('works the desk but cannot delete products or open platform functions', async () => {
    expect((await desk.from('members').select('id', { count: 'exact', head: true }).eq('gym_id', ironPeak)).count).toBeGreaterThan(0);
    const p = (await service.from('products').select('id').eq('gym_id', ironPeak).limit(1).single()).data!;
    await desk.from('products').delete().eq('id', p.id);
    expect((await service.from('products').select('id').eq('id', p.id)).data).toHaveLength(1);
    expect((await desk.rpc('platform_gym_list')).error?.message).toMatch(/Platform admins only/);
  });
});

describe('receipt numbers', () => {
  it('stay unique and continuous under 20 parallel payments', async () => {
    const members = (await service.from('members').select('id').eq('gym_id', ironPeak).gte('end_on', '2026-01-01').order('code').limit(20)).data!;
    expect(members).toHaveLength(20);
    const results = await Promise.all(
      members.map((m) => owner.functions.invoke('record-payment', { body: { gymId: ironPeak, kind: 'take', input: { memberId: m.id, mode: 'renew', amount: 100, method: 'Cash' } } })),
    );
    const ids = results.map((r) => (r.data as { receiptId: string }).receiptId);
    expect(results.filter((r) => r.error)).toHaveLength(0);
    const numbers = (await service.from('receipts').select('number').in('id', ids)).data!.map((r) => Number(r.number.split('/')[2])).sort((a, b) => a - b);
    expect(new Set(numbers).size).toBe(20);
    expect(numbers[19] - numbers[0]).toBe(19);
    // Clean up: void them again (newest first per member is the only one each, so all are voidable).
    for (const id of ids) expect((await owner.rpc('void_payment', { p_receipt_id: id })).error).toBeNull();
  });

  it('the server recomputes amounts: an inflated payment is capped at what is owed', async () => {
    const m = (await service.from('members').select('id').eq('gym_id', ironPeak).gte('end_on', '2027-02-01').order('code').limit(1).single()).data!;
    const r = await owner.functions.invoke('record-payment', { body: { gymId: ironPeak, kind: 'take', input: { memberId: m.id, mode: 'renew', amount: 9_999_999, method: 'UPI' } } });
    const rc = (await service.from('receipts').select('total, paid').eq('id', (r.data as { receiptId: string }).receiptId).single()).data!;
    expect(rc.paid).toBe(rc.total);
    expect(rc.paid).toBeLessThan(100_000);
    await owner.rpc('void_payment', { p_receipt_id: (r.data as { receiptId: string }).receiptId });
  });
});

describe('check-in cooldown', () => {
  it('refuses a second check-in within 2 hours', async () => {
    const m = (await service.from('members').select('id').eq('gym_id', ironPeak).order('code', { ascending: false }).limit(1).single()).data!;
    await service.from('check_ins').delete().eq('member_id', m.id).gte('checked_in_at', new Date(Date.now() - 3 * 3600_000).toISOString());
    const first = await desk.rpc('check_in', { p_member_id: m.id });
    const second = await desk.rpc('check_in', { p_member_id: m.id });
    expect(first.data).toMatchObject({ ok: true });
    expect(second.data).toMatchObject({ ok: false, reason: 'recent' });
  });
});

describe('public endpoints', () => {
  it('a lead submission becomes an unread form inquiry; repeats are rate-limited', async () => {
    const anon = createClient<Database>(E.API_URL, E.ANON_KEY, { auth: { persistSession: false } });
    const phone = `98${String(Date.now()).slice(-8)}`;
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(await anon.rpc('submit_lead', { p_slug: 'ironpeak', p: { name: 'Test Lead', phone, channel: 'instagram', values: { interest: 'Strength' } } }));
    expect(ids.slice(0, 3).every((r) => !r.error)).toBe(true);
    expect(ids[3].error?.message).toMatch(/Too many/);
    const q = (await service.from('inquiries').select('via, unread, source, interest, channel').eq('id', ids[0].data!).single()).data!;
    expect(q).toMatchObject({ via: 'form', unread: true, source: 'Instagram', interest: 'Strength', channel: 'instagram' });
    await service.from('inquiries').delete().eq('phone', phone);
  });

  it('a receipt opens by its token only', async () => {
    const r = (await service.from('receipts').select('public_token, number').eq('gym_id', ironPeak).limit(1).single()).data!;
    const anon = createClient<Database>(E.API_URL, E.ANON_KEY, { auth: { persistSession: false } });
    const ok = await anon.rpc('get_public_receipt', { p_token: r.public_token });
    expect((ok.data as { number: string }).number).toBe(r.number);
    expect((await anon.rpc('get_public_receipt', { p_token: crypto.randomUUID() })).data).toBeNull();
  });
});

describe('hardening', () => {
  it('the public config view is read-only, even for signed-in staff', async () => {
    const anon = createClient<Database>(E.API_URL, E.ANON_KEY, { auth: { persistSession: false } });
    for (const c of [anon, owner]) {
      await (c.from('gym_public_config') as unknown as { update: (v: object) => { eq: (k: string, v: string) => Promise<unknown> } }).update({ name: 'Hacked' }).eq('slug', 'ironpeak');
    }
    expect((await service.from('gyms').select('name').eq('slug', 'ironpeak').single()).data!.name).toBe('Iron Peak Fitness');
  });

  it("users can't change their profile email (invites trust auth, not profiles)", async () => {
    const me = (await owner.auth.getUser()).data.user!;
    const r = await owner.from('profiles').update({ email: 'kabir@pulseathletics.in' }).eq('user_id', me.id);
    expect(r.error).toBeTruthy();
    expect((await service.from('profiles').select('email').eq('user_id', me.id).single()).data!.email).toBe('rohit@ironpeak.fit');
    expect((await owner.from('profiles').update({ full_name: 'Rohit Malhotra' }).eq('user_id', me.id)).error).toBeNull();
  });

  it('a new member cannot be linked to a referrer from another gym', async () => {
    const zfMember = (await service.from('members').select('id').eq('gym_id', zenFlow).limit(1).single()).data!;
    const plan = (await service.from('membership_plans').select('id').eq('gym_id', ironPeak).eq('code', 'monthly').single()).data!;
    const r = await owner.functions.invoke('record-payment', {
      body: { gymId: ironPeak, kind: 'add', input: { firstName: 'Cross', lastName: 'Gym', gender: 'M', phone: '9000000001', birthday: '1990-01-01', planId: plan.id, startOn: '2026-12-24', paid: 0, method: 'UPI', referrerId: zfMember.id } },
    });
    expect(r.error).toBeTruthy();
    expect((await service.from('referrals').select('id').eq('referrer_id', zfMember.id).eq('gym_id', ironPeak)).data).toEqual([]);
  });
});

describe('owner-only decisions and limits', () => {
  it('front desk cannot void payments, save offers or reward referrals', async () => {
    const rc = (await service.from('receipts').select('id').eq('gym_id', ironPeak).eq('voided', false).limit(1).single()).data!;
    expect((await desk.rpc('void_payment', { p_receipt_id: rc.id })).error?.message).toMatch(/Only the gym owner/);
    expect((await desk.rpc('save_offer', { p_gym_id: ironPeak, p: { title: 'x', code: 'DESK1', type: 'amount', value: 100, validFrom: '2026-12-24', validTo: '2026-12-31', forNew: true, forRenewals: true } })).error?.message).toMatch(/Only the gym owner/);
    const ref = (await service.from('referrals').select('id').eq('gym_id', ironPeak).in('status', ['lead', 'joined', 'ready']).limit(1).single()).data!;
    expect((await desk.rpc('reward_referral', { p_referral_id: ref.id, p_choice: { type: 'days', days: 30 }, p_note: '' })).error?.message).toMatch(/Only the gym owner/);
    expect((await owner.rpc('reward_referral', { p_referral_id: ref.id, p_choice: { type: 'amount', amount: 5_000_000 }, p_note: '' })).error?.message).toMatch(/too large/);
  });

  it('an owner cannot change an existing staff member’s role by re-inviting them', async () => {
    const r = await owner.functions.invoke('platform-invite-staff', {
      body: { gymId: ironPeak, email: 'frontdesk@ironpeak.fit', name: 'Desk', role: 'front_desk', redirectTo: 'http://localhost:5180/set-password' },
    });
    expect(r.error).toBeTruthy();
    const deskId = (await desk.auth.getUser()).data.user!.id;
    expect((await service.from('gym_staff').select('role').eq('gym_id', ironPeak).eq('user_id', deskId).single()).data!.role).toBe('front_desk');
  });

  it('rejects a renewal start date far from today', async () => {
    const m = (await service.from('members').select('id, start_on, end_on').eq('gym_id', ironPeak).order('code').limit(1).single()).data!;
    const r = await owner.functions.invoke('record-payment', { body: { gymId: ironPeak, kind: 'take', input: { memberId: m.id, mode: 'renew', startOn: '2019-01-01', amount: 100, method: 'UPI' } } });
    expect(r.error).toBeTruthy();
    const after = (await service.from('members').select('start_on, end_on').eq('id', m.id).single()).data!;
    expect(after).toEqual({ start_on: m.start_on, end_on: m.end_on });
  });
});

describe('invites and existing accounts', () => {
  it('only an account with no gym or admin role can be replaced, atomically', async () => {
    const { data: created } = await service.auth.admin.createUser({ email: `unclaimed+${Date.now()}@example.test`, password: crypto.randomUUID(), email_confirm: true });
    const unclaimed = created.user!.id;
    expect((await service.rpc('delete_unclaimed_user', { p_user_id: unclaimed })).data).toBe(true);
    expect((await service.auth.admin.getUserById(unclaimed)).data.user).toBeNull();
    const deskId = (await desk.auth.getUser()).data.user!.id;
    expect((await service.rpc('delete_unclaimed_user', { p_user_id: deskId })).data).toBe(false);
    expect((await service.auth.admin.getUserById(deskId)).data.user?.id).toBe(deskId);
    expect((await owner.rpc('delete_unclaimed_user', { p_user_id: deskId })).error?.message).toMatch(/permission denied/);
  });
});
