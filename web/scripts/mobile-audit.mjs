// Mobile audit: screenshot every route at phone width and report horizontal overflow.
// Usage: npm run dev (port 5180), then `node scripts/mobile-audit.mjs [outDir] [width]`.
// With the database source (VITE_DATA_SOURCE=supabase) pass a login: LOGIN_EMAIL / LOGIN_PASSWORD
// (a staff member of GYM); add ADMIN_EMAIL / ADMIN_PASSWORD to audit the platform admin too.
/* global document, getComputedStyle */
import { mkdirSync } from 'node:fs';

import { chromium } from 'playwright';

const OUT = process.argv[2] ?? 'screenshots/mobile';
const WIDTH = Number(process.argv[3] ?? 390);
const GYM = process.env.GYM ?? 'ironpeak';
const ROUTES = ['/', '/members', '/members/new', '/fees', '/attendance', '/renewals', '/reminders', '/inquiries', '/inquiries/new', '/referrals', '/offers', '/offers/new', '/events', '/events/new', '/birthdays', '/store', '/store/products', '/store/products/new', '/store/sales', '/settings'];
// Detail pages: open the first matching link from a list page.
const DETAILS = [
  ['/members', 'a[href^="/members/"]:not([href="/members/new"])'],
  ['/attendance', 'a[href^="/attendance/"]'],
  ['/inquiries', 'a[href^="/inquiries/"]:not([href="/inquiries/new"])'],
  ['/offers', 'a[href^="/offers/"]:not([href="/offers/new"])'],
  ['/events', 'a[href^="/events/"]:not([href="/events/new"])'],
  ['/store/products', 'a[href^="/store/products/"]:not([href$="/new"])'],
  ['/fees', 'a[href^="/receipts/"]'],
];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
const page = await context.newPage();
const report = [];

async function audit(slug) {
  await page.locator('main [aria-busy="true"]').first().waitFor({ state: 'detached', timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(600);
  const result = await page.evaluate((vw) => {
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || el.closest("aside[inert]")) continue;
      if (r.right > vw + 1 || r.left < -1) {
        // Skip elements inside an intentional horizontal scroller.
        let p = el.parentElement, scrolled = false;
        while (p) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) { scrolled = true; break; } p = p.parentElement; }
        if (getComputedStyle(el).position === 'fixed' && r.left >= vw) continue;
        if (!scrolled) offenders.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${Math.round(r.left)}→${Math.round(r.right)}]`);
      }
    }
    return { scrollWidth: document.documentElement.scrollWidth, offenders: offenders.slice(0, 8) };
  }, WIDTH);
  await page.screenshot({ path: `${OUT}/${slug}.png`, fullPage: true });
  report.push(`${slug}: scrollWidth=${result.scrollWidth}${result.offenders.length ? '\n   ' + result.offenders.join('\n   ') : ''}`);
}

async function signIn(url, email, password) {
  await page.goto(url);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

if (process.env.LOGIN_EMAIL) {
  await page.goto(`http://${GYM}.localhost:5180/login`);
  await page.getByLabel('Email').waitFor();
  await audit('login');
  await signIn(`http://${GYM}.localhost:5180/login`, process.env.LOGIN_EMAIL, process.env.LOGIN_PASSWORD ?? '');
}

for (const path of ROUTES) {
  await page.goto(`http://${GYM}.localhost:5180${path}`);
  await page.getByRole('main').waitFor();
  await audit(path === '/' ? 'dashboard' : path.slice(1).replace(/\//g, '-'));
}
for (const [list, sel] of DETAILS) {
  await page.goto(`http://${GYM}.localhost:5180${list}`);
  await page.getByRole('main').waitFor();
  const link = page.locator(`main ${sel}`).first();
  if (!(await link.count().catch(() => 0))) { await page.waitForTimeout(800); }
  if (!(await link.count())) { report.push(`${list} detail: no link found`); continue; }
  const href = await link.getAttribute('href');
  await page.goto(`http://${GYM}.localhost:5180${href}`);
  await page.getByRole('main').waitFor();
  await audit(`${list.slice(1).replace(/\//g, '-')}-detail`);
}
if (process.env.ADMIN_EMAIL) {
  await signIn('http://admin.localhost:5180/login', process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD ?? '');
  for (const [slug, path] of [['platform-gyms', '/'], ['platform-new-gym', '/gyms/new']]) {
    await page.goto(`http://admin.localhost:5180${path}`);
    await page.getByRole('main').waitFor();
    await audit(slug);
  }
  const first = page.locator('main a[href^="/gyms/"]:not([href="/gyms/new"])').first();
  await page.goto('http://admin.localhost:5180/');
  await first.waitFor();
  await page.goto(`http://admin.localhost:5180${await first.getAttribute('href')}`);
  await page.getByRole('main').waitFor();
  await audit('platform-gym-detail');
}
await browser.close();
console.log(report.join('\n'));
