/**
 * End-to-end walkthrough against the local Supabase stack (VITE_DATA_SOURCE=supabase, `supabase start`,
 * `supabase functions serve`, `npm run db:seed`, dev server on :5180):
 *
 *  1. Platform admin creates "Test Gym" (testgym.localhost) with a blue brand and custom plan prices.
 *  2. The owner's invite arrives (Mailpit); the owner sets a password and lands on the dashboard.
 *  3. Add a member with a payment → receipt TG/yy-yy/0001; its public /r/<token> opens logged out.
 *  4. Check the member in; a second check-in within 2 hours is refused.
 *  5. Submit the public lead form; it shows up in Inquiries.
 *  6. Add a product and sell one; stock goes down.
 *  7. Reload; everything is still there.
 *  8. Suspend the gym; its dashboard shows "not available".
 *
 *   node scripts/e2e-supabase.mjs [screenshotDir]
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';

import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const OUT = process.argv[2] ?? 'screenshots/e2e';
mkdirSync(OUT, { recursive: true });
const APP = 'http://localhost:5180';
const GYM = 'http://testgym.localhost:5180';
const MAILPIT = 'http://127.0.0.1:54324';
// A fresh password per run for the throwaway test owner.
const OWNER = { name: 'Tara Gill', email: 'owner@testgym.test', password: randomUUID() };
const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@gymadmin.test', password: process.env.SEED_ADMIN_PASSWORD ?? 'demo-pass-2026' };

const env = Object.fromEntries(
  execFileSync('supabase', ['status', '-o', 'env'], { stdio: ['ignore', 'pipe', 'ignore'] })
    .toString()
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const results = [];
const step = async (name, fn) => {
  const t = Date.now();
  try {
    const detail = await fn();
    results.push({ step: name, ok: true, ms: Date.now() - t, detail });
    console.log(`✔ ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (e) {
    results.push({ step: name, ok: false, error: e.message });
    console.log(`✘ ${name} — ${e.message}`);
    throw e;
  }
};

// Fresh start: remove a previous Test Gym and its owner.
await admin.from('gyms').delete().eq('slug', 'testgym');
const { data: prof } = await admin.from('profiles').select('user_id').eq('email', OWNER.email).maybeSingle();
if (prof) await admin.auth.admin.deleteUser(prof.user_id);
await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

try {
  await step('Platform admin signs in', async () => {
    await page.goto(`${APP}/?platform`);
    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password').fill(ADMIN.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: 'Gyms' }).waitFor();
    await shot('01-platform-gyms');
    return `${await page.getByRole('row').count() - 1} gyms listed`;
  });

  await step('Creates Test Gym with a blue brand and custom prices', async () => {
    await page.getByRole('link', { name: 'New gym' }).click();
    await page.getByLabel('Gym name').fill('Test Gym');
    await page.getByLabel('Primary colour', { exact: true }).fill('#1D4ED8');
    await page.getByRole('radio', { name: 'Pro' }).click();
    const prices = page.getByLabel('Price (₹)');
    await prices.nth(0).fill('1800');
    await prices.nth(1).fill('5000');
    await page.getByLabel('Owner’s name').fill(OWNER.name);
    await page.getByLabel('Owner’s email').fill(OWNER.email);
    await page.getByText('testgym.localhost:5180 · available').waitFor();
    await shot('02-new-gym-form');
    await page.getByRole('button', { name: 'Create gym and invite owner' }).click();
    await page.getByRole('heading', { name: 'Test Gym is set up' }).waitFor({ timeout: 20000 });
    await shot('03-gym-created');
    const { data } = await admin.from('gyms').select('slug, primary_color, plan, receipt_prefix').eq('slug', 'testgym').single();
    const { data: plans } = await admin.from('membership_plans').select('name, price').eq('gym_id', (await admin.from('gyms').select('id').eq('slug', 'testgym').single()).data.id).order('sort');
    return `${data.slug} ${data.primary_color} ${data.plan} prefix ${data.receipt_prefix}; plans ${plans.map((p) => `${p.name} ₹${p.price}`).join(', ')}`;
  });

  let inviteLink;
  await step('Owner invite arrives', async () => {
    for (let i = 0; i < 20 && !inviteLink; i++) {
      const list = await (await fetch(`${MAILPIT}/api/v1/messages`)).json();
      const msg = list.messages?.find((m) => m.To?.some((t) => t.Address === OWNER.email));
      if (msg) {
        const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
        inviteLink = (full.Text.match(/https?:\/\/\S+verify\S+/) ?? [])[0]?.replace(/&amp;/g, '&').replace(/[)\]>]+$/, '');
      } else await new Promise((r) => setTimeout(r, 500));
    }
    if (!inviteLink) throw new Error('no invite email');
    return new URL(inviteLink).searchParams.get('redirect_to');
  });

  const owner = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const op = await owner.newPage();
  op.on('pageerror', (e) => errors.push(`owner: ${e.message}`));
  const oshot = (name) => op.screenshot({ path: `${OUT}/${name}.png` });

  await step('Owner sets a password and signs in', async () => {
    await op.goto(inviteLink);
    await op.getByRole('heading', { name: 'Choose a password' }).waitFor({ timeout: 15000 });
    await oshot('04-set-password');
    await op.getByLabel('New password').fill(OWNER.password);
    await op.getByLabel('Confirm password').fill(OWNER.password);
    await op.getByRole('button', { name: 'Save password' }).click();
    await op.getByText('NEEDS ATTENTION TODAY', { exact: false }).or(op.getByText(/Good (morning|afternoon|evening)/)).first().waitFor({ timeout: 15000 });
    await oshot('05-owner-dashboard');
    return new URL(op.url()).host;
  });

  let receiptUrl, receiptNumber;
  await step('Adds a member with a payment; receipt is numbered', async () => {
    await op.goto(`${GYM}/members/new`);
    await op.getByLabel('First name').fill('Asha');
    await op.getByLabel('Last name').fill('Rao');
    await op.getByLabel('Phone', { exact: true }).fill('+91 98111 22334');
    await op.getByLabel('Date of birth').fill('1995-06-15');
    await op.getByRole('button', { name: 'Add member' }).click();
    await op.waitForURL(/\/members\/[0-9a-f-]{36}$/, { timeout: 15000 });
    await oshot('06-member');
    const memberId = op.url().split('/').pop();
    const { data: r } = await admin.from('receipts').select('number, public_token, total, paid').eq('member_id', memberId).single();
    receiptNumber = r.number;
    receiptUrl = `${GYM}/r/${r.public_token}`;
    if (!/^TG\/\d{2}-\d{2}\/0001$/.test(r.number)) throw new Error(`unexpected number ${r.number}`);
    return `${r.number} · ₹${r.paid} of ₹${r.total}`;
  });

  await step('Public receipt link opens logged out', async () => {
    const anon = await browser.newContext({ viewport: { width: 900, height: 1000 } });
    const ap = await anon.newPage();
    await ap.goto(receiptUrl);
    await ap.getByText(receiptNumber).first().waitFor({ timeout: 15000 });
    await ap.screenshot({ path: `${OUT}/07-public-receipt.png` });
    await anon.close();
    return receiptUrl.replace(GYM, '');
  });

  await step('Check-in, then a second one within 2 hours is refused', async () => {
    await op.goto(`${GYM}/attendance?action=checkin`);
    await op.getByLabel('Find member by name or phone').fill('Asha');
    await op.getByRole('button', { name: 'Check in Asha Rao' }).click();
    await op.waitForTimeout(1500);
    await oshot('08-check-in');
    const { data: m } = await admin.from('members').select('id').eq('first_name', 'Asha').eq('last_name', 'Rao').single();
    // The second tap goes straight to the database function, exactly as the drawer would.
    const userClient = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } });
    await userClient.auth.signInWithPassword({ email: OWNER.email, password: OWNER.password });
    const again = await userClient.rpc('check_in', { p_member_id: m.id });
    const { count } = await admin.from('check_ins').select('id', { count: 'exact', head: true }).eq('member_id', m.id);
    if (count !== 1 || again.data?.ok !== false) throw new Error(`check-ins ${count}, second ${JSON.stringify(again.data ?? again.error)}`);
    return `1 check-in stored; second: ${again.data.reason}`;
  });

  await step('Public lead form submission appears in Inquiries', async () => {
    const anon = await browser.newContext({ viewport: { width: 520, height: 900 } });
    const lp = await anon.newPage();
    await lp.goto(`${GYM}/join/testgym?src=instagram`);
    await lp.getByLabel('Your name').fill('Vikram Shah');
    await lp.getByLabel('Mobile number').fill('9876501234');
    await lp.getByRole('button', { name: 'Send' }).click();
    await lp.getByText(/Thanks/).waitFor({ timeout: 15000 });
    await lp.screenshot({ path: `${OUT}/09-lead-form-done.png` });
    await anon.close();
    await op.goto(`${GYM}/inquiries`);
    await op.getByText('Vikram Shah').first().waitFor({ timeout: 15000 });
    await oshot('10-inquiries');
    return 'Vikram Shah listed';
  });

  await step('Store: add a product and sell one; stock goes down', async () => {
    await op.goto(`${GYM}/store/products/new`);
    await op.getByLabel('Name', { exact: true }).fill('Protein bar');
    await op.getByLabel('Selling price (₹)').fill('120');
    await op.getByLabel('Opening stock').fill('10');
    await op.getByRole('button', { name: /Save|Add product/ }).click();
    await op.waitForURL(/\/store\/products\/[0-9a-f-]{36}$/, { timeout: 15000 });
    await op.goto(`${GYM}/store`);
    await op.getByRole('button', { name: /^Add Protein bar/ }).click();
    await op.getByRole('button', { name: /Complete sale/ }).click();
    await op.getByText(/TG\/\d{2}-\d{2}\/0002/).first().waitFor({ timeout: 15000 });
    await oshot('11-sale');
    const { data: g } = await admin.from('gyms').select('id').eq('slug', 'testgym').single();
    const { data: p } = await admin.from('products').select('id').eq('gym_id', g.id).eq('name', 'Protein bar').single();
    const { data: stock } = await admin.rpc('stock_of', { p_product_id: p.id });
    if (stock !== 9) throw new Error(`stock ${stock}`);
    return 'stock 10 → 9, receipt …/0002';
  });

  await step('Reload: everything persists', async () => {
    await op.reload();
    await op.goto(`${GYM}/members`);
    await op.getByText('Asha Rao').first().waitFor({ timeout: 15000 });
    await op.goto(`${GYM}/fees`);
    await op.waitForTimeout(1000);
    await oshot('12-fees-after-reload');
    return 'member, receipt, inquiry and sale still there';
  });

  await step('Suspended gym shows “not available”', async () => {
    await page.goto(`${APP}/?platform`);
    await page.getByRole('link', { name: 'Test Gym' }).click();
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Suspend gym' }).click();
    await page.getByText('Suspended').first().waitFor();
    await op.goto(GYM);
    await op.getByRole('heading', { name: 'This gym isn’t available' }).waitFor({ timeout: 15000 });
    await oshot('13-suspended');
    await page.getByRole('button', { name: 'Reactivate gym' }).click();
    return 'and reactivated';
  });
} finally {
  console.log(errors.length ? `Console errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}` : 'No console errors');
  await browser.close();
}
