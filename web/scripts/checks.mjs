/* global document, getComputedStyle */
// Behaviour checks against the running dev server (npm run dev).
// Flags, gated URLs, overrides, config error flow, ⌘K, and Pulse contrast.
import { chromium } from 'playwright';

const PORT = process.env.PORT ?? '5180';
const url = (gym, path = '/') => `http://${gym}.localhost:${PORT}${path}`;
const results = [];
const problems = [];
const check = (name, ok, detail = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

const browser = await chromium.launch();

async function open(gym, path = '/', viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${gym}${path}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${gym}${path}: ${e.message}`));
  await page.goto(url(gym, path));
  await page.getByRole('main').waitFor();
  if (new URL(url(gym, path)).pathname === '/') await page.getByText('Active members').first().waitFor();
  return { page, context };
}

async function demo(page, fn) {
  await page.getByRole('button', { name: 'Demo' }).click();
  await fn(page.getByRole('dialog', { name: 'Demo controls' }));
  await page.keyboard.press('Escape');
}
const setOverride = (d, label, value) => d.getByRole('radiogroup', { name: `${label} override` }).getByRole('radio', { name: value }).click();
const navNames = (page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent.trim()));
const cardTitles = (page) => page.locator('main h2').allTextContents();

// 1. Starter gym: locked items keep a lock in the nav and show ProLock by URL.
{
  const { page, context } = await open('zenflow');
  const nav = await navNames(page);
  check('Starter nav shows locked items with (Pro)', ['Reminders (Pro)', 'Inquiries (Pro)', 'Events (Pro)'].every((n) => nav.includes(n)), nav.join(', '));
  const titles = await cardTitles(page);
  check('Starter dashboard has "More with Pro" and no Revenue card', titles.includes('More with Pro') && !titles.includes('Revenue'));
  check('Starter dashboard has no individual lock tiles', (await page.getByText('is part of Pro').count()) === 0);
  await page.goto(url('zenflow', '/events'));
  const lock = page.getByRole('heading', { name: 'Events is part of Pro' });
  await lock.waitFor();
  check('Locked URL shows full-page ProLock', await lock.isVisible());
  check('Locked URL keeps the address', page.url().endsWith('/events'));
  await context.close();
}

// 2. Override off → hidden: removed from nav, typed URL redirects home.
{
  const { page, context } = await open('ironpeak');
  await demo(page, (d) => setOverride(d, 'Events', 'Off'));
  const nav = await navNames(page);
  check('Hidden feature removed from nav', !nav.some((n) => n.startsWith('Events')), nav.join(', '));
  check('Hidden feature removed from dashboard grid', !(await cardTitles(page)).includes('Next event'));
  check('Hidden quick action removed', (await page.getByRole('link', { name: /New event/ }).count()) === 0);
  await page.goto(url('ironpeak', '/events/e1'));
  await page.getByRole('main').waitFor();
  check('Typed hidden URL redirects to /', new URL(page.url()).pathname === '/', page.url());
  await context.close();
}

// 3. Grid reflow when plan / overrides change (live, no reload).
{
  const { page, context } = await open('ironpeak');
  const pro = await cardTitles(page);
  await demo(page, (d) => d.getByRole('radiogroup', { name: 'Plan' }).getByRole('radio', { name: 'Starter' }).click());
  const starter = await cardTitles(page);
  check('Pro → Starter drops Revenue and adds More with Pro', pro.includes('Revenue') && !starter.includes('Revenue') && starter.includes('More with Pro'));
  const proNav = await navNames(page);
  check('Pro → Starter locks nav items live', proNav.includes('Events (Pro)'));
  await demo(page, (d) => setOverride(d, 'Revenue analytics', 'On'));
  const withRev = await cardTitles(page);
  check('Starter + revenue override On shows Revenue', withRev.includes('Revenue'));
  const summary = await page.locator('section', { has: page.getByRole('heading', { name: 'More with Pro' }) }).textContent();
  check('More with Pro no longer lists Revenue analytics', !summary.includes('Revenue analytics'));
  // No holes: every grid row fills all 12 columns.
  const rows = await page.evaluate(() => {
    const grids = [...document.querySelectorAll('main [style*="grid-column"]')].map((el) => ({ top: Math.round(el.getBoundingClientRect().top), span: Number(el.style.gridColumn.replace('span ', '')), parent: el.parentElement }));
    const byRow = new Map();
    for (const g of grids) {
      const key = `${[...document.querySelectorAll('main *')].indexOf(g.parent)}:${g.top}`;
      byRow.set(key, (byRow.get(key) ?? 0) + g.span);
    }
    return [...byRow.values()];
  });
  check('Every grid row spans 12 columns (no holes)', rows.every((r) => r === 12), rows.join(','));
  await context.close();
}

// 4. Edge cases: everything off; everything on with Starter.
{
  const { page, context } = await open('pulse');
  await demo(page, async (d) => {
    for (const label of ['Fees & collections', 'Attendance', 'Renewals', 'Birthdays', 'Revenue analytics', 'Payment reminders', 'Inquiries & follow-ups', 'Events', 'Referral program', 'Offers', 'Store & inventory']) await setOverride(d, label, 'Off');
  });
  const nav = await navNames(page);
  check('All features off: nav is Dashboard + Members', nav.join('|') === 'Dashboard|Members', nav.join(', '));
  check('All features off: "All clear" bar', await page.getByText('All clear').isVisible());
  check('All features off: no bell', (await page.getByRole('button', { name: 'Reminders' }).count()) === 0);
  await page.screenshot({ path: 'screenshots/edge-all-off.png' });
  await demo(page, async (d) => {
    await d.getByRole('radiogroup', { name: 'Plan' }).getByRole('radio', { name: 'Starter' }).click();
    for (const label of ['Fees & collections', 'Attendance', 'Renewals', 'Birthdays', 'Revenue analytics', 'Payment reminders', 'Inquiries & follow-ups', 'Events', 'Referral program', 'Offers', 'Store & inventory']) await setOverride(d, label, 'On');
  });
  const titles = await cardTitles(page);
  check('Starter + all On: full dashboard, no Pro summary', titles.includes('Revenue') && titles.includes('Next event') && !titles.includes('More with Pro'));
  check('Starter + all On: no locks in nav', !(await navNames(page)).some((n) => n.includes('(Pro)')));
  await context.close();
}

// 5. Config error → retry screen → continue offline (cached config).
{
  const { page, context } = await open('ironpeak');
  await demo(page, (d) => d.getByRole('checkbox', { name: /Simulate config error/ }).check());
  await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 5000 });
  check('Config error shows Try again + Continue offline', await page.getByRole('button', { name: 'Continue offline' }).isVisible());
  await page.getByRole('button', { name: 'Continue offline' }).click();
  await page.getByRole('main').waitFor();
  check('Continue offline uses the cached config', await page.getByText('Offline — showing your last saved gym settings.').isVisible());
  check('Cached config keeps the gym brand', (await page.title()) === 'Iron Peak Admin');
  await context.close();
}

// 6. Subdomain + ?gym= resolution, head tags.
{
  const { page, context } = await open('localhost', '/?gym=pulse');
  check('?gym= fallback picks Pulse', (await page.title()) === 'Pulse Admin');
  const head = await page.evaluate(() => ({ icon: document.querySelector('link[rel=icon]')?.getAttribute('href') ?? '', theme: document.querySelector('meta[name=theme-color]')?.getAttribute('content') }));
  check('Monogram favicon + theme-color set', head.icon.startsWith('data:image/svg+xml') && !!head.theme, head.theme);
  await context.close();
}

// 7. ⌘K palette + keyboard.
{
  const { page, context } = await open('ironpeak');
  await page.keyboard.press('Tab');
  check('First Tab reaches the skip link', (await page.evaluate(() => document.activeElement?.textContent)) === 'Skip to content');
  await page.keyboard.press('ControlOrMeta+k');
  const box = page.getByRole('combobox', { name: 'Search members and pages' });
  await box.waitFor();
  await box.fill('kapoor');
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/members\/m\d+/);
  check('⌘K → type → Enter opens a member', /\/members\/m\d+$/.test(page.url()), page.url());
  await context.close();
}

// 8. Pulse yellow readable in light mode (computed tokens).
{
  const { page, context } = await open('pulse');
  await demo(page, (d) => d.getByRole('radiogroup', { name: 'Colour mode' }).getByRole('radio', { name: 'Light' }).click());
  const c = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const v = (n) => s.getPropertyValue(n).trim();
    const lum = (hex) => {
      const n = parseInt(hex.slice(1), 16);
      const ch = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
    };
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    return {
      primary: v('--color-primary'),
      onPrimaryRatio: ratio(v('--color-on-primary'), v('--color-primary')),
      brandTextRatio: ratio(v('--color-brand-text'), v('--color-surface')),
      graphicRatio: ratio(v('--color-graphic'), v('--color-surface')),
    };
  });
  check('Pulse light: dark text on yellow ≥ 4.5', c.onPrimaryRatio >= 4.5, c.onPrimaryRatio.toFixed(2));
  check('Pulse light: brandText on white ≥ 4.5', c.brandTextRatio >= 4.5, c.brandTextRatio.toFixed(2));
  check('Pulse light: graphic on white ≥ 3', c.graphicRatio >= 3, c.graphicRatio.toFixed(2));
  await context.close();
}

// ---------- Phase 3: Members, Fees, Attendance ----------
const chipCount = async (page, label) => {
  const chip = page.getByRole('group', { name: /^Filter / }).getByRole('button', { name: new RegExp(`^${label}\\s+\\d+$`) });
  await chip.waitFor();
  return Number((await chip.textContent()).match(/(\d+)$/)[1]);
};
const firstNumber = async (locator) => Number((await locator.first().textContent()).replace(/[^\d]/g, ''));

// 9. Totals agree across pages.
{
  const { page, context } = await open('ironpeak');
  const active = await firstNumber(page.locator('a[href="/members?filter=active"] .srOnly'));
  const duesTile = await firstNumber(page.getByRole('link', { name: /Overdue dues/ }).locator('span').nth(2));
  const renewalsTile = await firstNumber(page.getByRole('link', { name: /Renewals in 7 days/ }).locator('span').nth(2));
  await page.getByRole('link', { name: /Active members/ }).click();
  await page.waitForURL(/\/members\?filter=active/);
  check('Dashboard active members = Members "Active" chip', (await chipCount(page, 'Active')) === active, `${active}`);
  await page.goto(url('ironpeak', '/fees?filter=dues'));
  check('Dashboard overdue dues = Fees "All dues" chip', (await chipCount(page, 'All dues')) === duesTile, `${duesTile}`);
  await page.goto(url('ironpeak', '/attendance'));
  check('Dashboard active members = Attendance "All active" chip', (await chipCount(page, 'All active')) === active);
  check('Renewals tile count is a number', renewalsTile > 0, `${renewalsTile}`);
  await context.close();
}

// 10. Table state lives in the URL: sort, filter, search, page; survives reload; row click.
{
  const { page, context } = await open('ironpeak', '/members');
  await chipCount(page, 'All');
  await page.getByRole('group', { name: 'Filter members' }).getByRole('button', { name: /^Overdue/ }).click();
  await page.getByRole('columnheader', { name: /Due/ }).getByRole('button').click();
  await page.getByRole('columnheader', { name: /Due/ }).getByRole('button').click();
  await page.waitForURL(/dir=desc/);
  await page.locator('th[aria-sort="descending"]').waitFor();
  const u = new URL(page.url());
  check('Filter + sort written to URL', u.searchParams.get('filter') === 'overdue' && u.searchParams.get('sort') === 'due' && u.searchParams.get('dir') === 'desc', u.search);
  const dues = await page.locator('tbody tr td:nth-child(5)').allTextContents();
  const nums = dues.map((d) => Number(d.replace(/[^\d]/g, '')));
  check('Sorted by due, descending', nums.every((n, i) => i === 0 || nums[i - 1] >= n), nums.slice(0, 4).join(','));
  await page.reload();
  await page.locator('tbody tr').first().waitFor();
  check('Reload keeps the view (aria-sort)', (await page.getByRole('columnheader', { name: /Due/ }).getAttribute('aria-sort')) === 'descending');
  await page.goto(url('ironpeak', '/members'));
  await page.getByRole('button', { name: 'Next' }).click();
  await page.waitForURL(/page=2/);
  await page.getByText('26–50 of 180').waitFor({ timeout: 5000 }).catch(() => {});
  check('Pagination writes page=2 and shows 26–50', await page.getByText('26–50 of 180').isVisible());
  check('25 rows per page', (await page.locator('tbody tr').count()) === 25);
  await page.getByRole('searchbox', { name: 'Search name or phone' }).fill('zzzz');
  await page.waitForURL(/q=zzzz/);
  check('Search resets to page 1', !new URL(page.url()).searchParams.has('page'));
  await page.getByRole('button', { name: 'Clear search and filters' }).waitFor({ timeout: 5000 }).catch(() => {});
  check('No-results state with a clear action', await page.getByRole('button', { name: 'Clear search and filters' }).isVisible());
  await page.getByRole('button', { name: 'Clear search and filters' }).click();
  await page.locator('tbody tr').first().locator('td').nth(2).click();
  await page.waitForURL(/\/members\/m\d+$/);
  check('Row click opens the member', true, new URL(page.url()).pathname);
  await page.getByRole('heading', { name: 'Membership' }).waitFor();
  check('Member detail renders membership + payments', await page.getByRole('heading', { name: 'Payments' }).isVisible());
  await page.goto(url('ironpeak', '/members/nope'));
  await page.getByText('Member not found').waitFor();
  check('Unknown member shows not-found state', true);
  await context.close();
}

// 11. Take payment from a dues row: balance only, receipt issued, dues drop.
{
  const { page, context } = await open('pulse', '/fees?action=pay');
  const dialog = page.getByRole('dialog', { name: 'Take payment' });
  await dialog.waitFor();
  check('Take payment without a member asks to choose one', await dialog.getByLabel('Member').isVisible());
  await page.keyboard.press('Escape');
  await page.waitForURL((u) => !u.searchParams.has('action'));
  check('Closing the drawer clears ?action', true);
  const duesTab = page.getByRole('link', { name: /^Dues\s*\d+$/ });
  const before = Number((await duesTab.textContent()).replace(/\D/g, ''));
  const row = page.locator('tbody tr').filter({ has: page.getByText('Part paid', { exact: true }) }).first();
  const name = (await row.locator('a').first().textContent()).trim();
  await row.getByRole('button', { name: /^Take payment from/ }).click();
  await dialog.getByRole('radio', { name: 'Pay balance', checked: true }).waitFor();
  check('Dues row opens Take payment on "Pay balance"', true, name);
  check('Pay balance says no days are added', await dialog.getByText(/No days are added/).isVisible());
  const amount = Number(await dialog.getByLabel('Collected now (₹)').inputValue());
  check('Amount defaults to what is owed', amount > 0, `₹${amount}`);
  await dialog.getByLabel('Collected now (₹)').fill(String(amount + 5000));
  check('Overpayment is refused', await dialog.getByText(/more than what’s owed/).isVisible());
  await dialog.getByLabel('Collected now (₹)').fill(String(amount));
  await dialog.getByRole('button', { name: /^Collect ₹/ }).click();
  await dialog.getByText(/received$/).waitFor();
  check('Payment confirms with a receipt number', await dialog.getByText(/^Receipt [A-Z]+\/\d\d-\d\d\/\d{4}/).isVisible());
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.waitForFunction((n) => {
    const t = [...document.querySelectorAll('nav[aria-label="Fees views"] a')].find((a) => a.textContent.startsWith('Dues'));
    return t && Number(t.textContent.replace(/\D/g, '')) === n;
  }, before - 1, { timeout: 5000 }).then(() => check('Dues count drops by 1 after paying in full', true, `${before} → ${before - 1}`), () => check('Dues count drops by 1 after paying in full', false));
  await page.getByRole('link', { name: 'Receipts', exact: true }).click();
  await page.waitForURL(/tab=receipts/);
  const firstRow = page.locator('tbody tr').filter({ hasText: /\/\d{4}/ }).first();
  await firstRow.waitFor();
  check('Newest receipt is listed first, for the member just paid', (await firstRow.textContent()).includes(name));
  await context.close();
}

// 12. Gating on Phase 3 routes; Starter hides reminder actions.
{
  const { page, context } = await open('zenflow', '/fees');
  await page.locator('tbody tr').first().waitFor();
  check('Starter: no Remind buttons on dues', (await page.getByRole('button', { name: /^Remind / }).count()) === 0);
  await demo(page, (d) => setOverride(d, 'Attendance', 'Off'));
  await page.goto(url('zenflow', '/attendance/m001'));
  await page.getByRole('main').waitFor();
  await page.waitForURL((u) => u.pathname === '/');
  check('Hidden attendance: detail URL redirects home', true);
  await page.goto(url('zenflow', '/members/m001'));
  await page.getByRole('heading', { name: 'Membership' }).waitFor();
  check('Hidden attendance: member detail drops the attendance card', (await page.getByRole('heading', { name: 'Attendance', exact: true }).count()) === 0);
  await page.goto(url('zenflow', '/members'));
  await page.locator('tbody tr').first().waitFor();
  check('Hidden attendance: Members drops the Last visit column', (await page.getByRole('columnheader', { name: /Last visit/ }).count()) === 0);
  await context.close();
}

// ---------- Phase 4: Renewals, Reminders, Inquiries, Events, Birthdays, Settings ----------
const chip = async (page, group, label) => {
  const c = page.getByRole('group', { name: group }).getByRole('button', { name: new RegExp(`^${label}\\s+\\d+$`) });
  await c.waitFor();
  return Number((await c.textContent()).match(/(\d+)$/)[1]);
};
const tileCount = (page, name) => firstNumber(page.getByRole('link', { name }).locator('span').nth(2));

// 13. Dashboard tiles match the Phase 4 pages.
{
  const { page, context } = await open('ironpeak');
  const renewals = await tileCount(page, /Renewals in 7 days/);
  const followUps = await tileCount(page, /Follow-ups due/);
  const birthdays = await tileCount(page, /Birthdays? today/);
  await page.getByRole('link', { name: /Renewals in 7 days/ }).click();
  await page.waitForURL(/\/renewals/);
  check('Dashboard renewals tile = Renewals "Next 7 days" chip', (await chip(page, 'Filter renewals', 'Next 7 days')) === renewals, `${renewals}`);
  await page.goto(url('ironpeak', '/'));
  await page.getByRole('link', { name: /Follow-ups due/ }).click();
  await page.waitForURL(/filter=due/);
  check('Dashboard follow-ups tile = Inquiries "Follow-up due" chip, filter applied', (await chip(page, 'Filter inquiries', 'Follow-up due')) === followUps && (await page.locator('tbody tr').count()) === followUps, `${followUps}`);
  await page.goto(url('ironpeak', '/'));
  await page.getByRole('link', { name: /Birthdays? today/ }).click();
  await page.waitForURL(/\/birthdays/);
  check('Dashboard birthdays tile = Birthdays "Today" chip', (await chip(page, 'Filter birthdays', 'Today')) === birthdays, `${birthdays}`);
  await context.close();
}

// 14. Inquiry add form, detail and status change.
{
  const { page, context } = await open('ironpeak', '/inquiries/new');
  await page.getByRole('button', { name: 'Add inquiry' }).click();
  check('New inquiry validates name and phone', (await page.getByText('Enter the lead’s name').isVisible()) && (await page.getByText('Enter a 10-digit phone number').isVisible()));
  await page.getByLabel('Name').fill('Test Lead');
  await page.getByLabel('Phone').fill('+91 98765 43210');
  await page.getByRole('button', { name: 'Add inquiry' }).click();
  check('New inquiry confirms', await page.getByText('Test Lead added').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.goto(url('ironpeak', '/inquiries'));
  await page.locator('tbody tr').first().locator('td').nth(2).click();
  await page.waitForURL(/\/inquiries\/q\d+$/);
  const lost = page.getByRole('radiogroup', { name: 'Inquiry status' }).getByRole('radio', { name: 'Lost' });
  await lost.click();
  check('Inquiry detail: status control updates', (await lost.getAttribute('aria-checked')) === 'true');
  await page.goto(url('ironpeak', '/inquiries/nope'));
  await page.getByText('Inquiry not found').waitFor();
  check('Unknown inquiry shows not-found state', true);
  await context.close();
}

// 15. Events: list, detail, new form, not found.
{
  const { page, context } = await open('pulse', '/events');
  const cards = page.getByRole('main').getByRole('link', { name: /booked/ });
  await cards.first().waitFor();
  check('Event cards are links with no nested interactive controls', (await page.locator('main li a button, main li a a').count()) === 0);
  await cards.first().click();
  await page.waitForURL(/\/events\/e\d+$/);
  await page.getByRole('heading', { name: /Booked members|Registered members/ }).waitFor();
  const booked = await firstNumber(page.locator('main').getByText(/^\d+ members$/));
  check('Event detail lists as many members as are booked', booked > 0, `${booked}`);
  await page.goto(url('pulse', '/events/new'));
  await page.getByRole('button', { name: 'Schedule event' }).click();
  check('New event validates the name', await page.getByText('Give the event a name (3+ characters)').isVisible());
  await page.getByLabel('Event name').fill('Summer Kickoff');
  await page.getByRole('button', { name: 'Schedule event' }).click();
  check('New event confirms', await page.getByText('Summer Kickoff scheduled').isVisible());
  await page.goto(url('pulse', '/events/nope'));
  await page.getByText('Event not found').waitFor();
  check('Unknown event shows not-found state', true);
  await context.close();
}

// 16. Reminders: queue vs history tabs, sending, and Settings.
{
  const { page, context } = await open('pulse', '/reminders');
  const before = await chip(page, 'Filter reminders', 'All');
  await page.getByRole('button', { name: /^Send / }).first().click();
  await page.getByRole('button', { name: /^Reminder sent to / }).first().waitFor();
  check('Sending a reminder marks the row Sent', true);
  await page.getByRole('link', { name: /^Sent\s*\d+$/ }).click();
  await page.waitForURL(/tab=history/);
  check('History tab shows sent reminders', (await page.locator('tbody tr').count()) > 0 && before > 0, `${before} queued`);
  await page.goto(url('pulse', '/settings'));
  await page.getByRole('heading', { name: 'Plan and features' }).waitFor();
  check('Settings shows the Pro plan with every feature included', (await page.getByText('Pro plan').count()) > 0 && (await page.getByText('Included', { exact: true }).count()) === 11);
  await context.close();
}

// 17. Starter and flag edge cases on Phase 4 routes.
{
  const { page, context } = await open('zenflow', '/settings');
  await page.getByRole('heading', { name: 'Plan and features' }).waitFor();
  check('Starter settings: 4 included, 7 Pro only', (await page.getByText('Included', { exact: true }).count()) === 4 && (await page.getByText('Pro only', { exact: true }).count()) === 7);
  for (const [path, heading] of [['/reminders', 'Payment reminders is part of Pro'], ['/inquiries/new', 'Inquiries & follow-ups is part of Pro'], ['/events/e1', 'Events is part of Pro']]) {
    await page.goto(url('zenflow', path));
    check(`Starter: ${path} shows ProLock`, await page.getByRole('heading', { name: heading }).waitFor({ timeout: 8000 }).then(() => true, () => false));
  }
  await page.goto(url('zenflow', '/renewals'));
  await page.locator('tbody tr').first().waitFor();
  check('Starter renewals: no Remind buttons, WhatsApp still there', (await page.getByRole('button', { name: /^Remind / }).count()) === 0 && (await page.getByRole('link', { name: /^WhatsApp / }).count()) > 0);
  await demo(page, (d) => setOverride(d, 'Birthdays', 'Off'));
  await page.goto(url('zenflow', '/birthdays'));
  await page.waitForURL((u) => u.pathname === '/');
  check('Hidden birthdays redirects home', true);
  await context.close();
}

// ---------- Data layer + Add member / Renew / Check-in ----------
const sideLink = (page, name) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });
const activeOnDashboard = (page) => firstNumber(page.locator('a[href="/members?filter=active"] .srOnly'));

// 18. Cache: revisiting a tab shows the data instantly (the mock API takes ~350ms).
{
  const { page, context } = await open('pulse');
  await sideLink(page, 'Members').click();
  await page.locator('tbody tr').first().waitFor();
  await sideLink(page, 'Dashboard').click();
  await sideLink(page, 'Members').click();
  const instant = await page.locator('tbody tr').first().waitFor({ timeout: 120 }).then(() => true, () => false);
  check('Revisiting Members shows cached rows without a skeleton', instant && (await page.locator('[aria-busy="true"]').count()) === 0);
  await sideLink(page, 'Dashboard').click();
  const dash = await page.getByText('Active members').first().waitFor({ timeout: 120 }).then(() => true, () => false);
  check('Revisiting the dashboard is instant too', dash);
  await context.close();
}

// 19. Add member: validation, duplicate warning, then the totals everywhere.
{
  const { page, context } = await open('pulse');
  const before = await activeOnDashboard(page);
  await page.getByRole('link', { name: /Add member/ }).click();
  await page.waitForURL(/\/members\/new$/);
  await page.getByRole('button', { name: 'Add member' }).click();
  check('Add member validates required fields', (await page.getByText('Enter a first name').isVisible()) && (await page.getByText('Enter a 10-digit phone number').isVisible()) && (await page.getByText('Enter a date of birth').isVisible()));
  await sideLink(page, 'Members').click();
  const phone = (await page.locator('tbody tr').first().locator('td').first().textContent()).match(/\+91 \d+/)[0];
  await page.getByRole('link', { name: /Add member/ }).click();
  await page.getByLabel('Phone', { exact: true }).fill(phone);
  check('Add member warns about a duplicate phone number', await page.getByText(/Already a member:/).waitFor({ timeout: 4000 }).then(() => true, () => false));
  await page.getByLabel('First name').fill('Zara');
  await page.getByLabel('Last name').fill('Testwala');
  await page.getByLabel('Phone', { exact: true }).fill('+91 90909 80808');
  await page.getByLabel('Date of birth').fill('1998-04-12');
  await page.getByLabel('Collected now (₹)').fill('1000');
  await page.getByRole('button', { name: 'Add member' }).click();
  await page.waitForURL(/\/members\/m181$/);
  await page.getByRole('heading', { name: 'Zara Testwala' }).waitFor();
  check('New member opens their profile with dues shown', await page.getByText(/₹500 due/).isVisible());
  await sideLink(page, 'Dashboard').click();
  let after = before;
  for (let i = 0; i < 20 && after === before; i++) {
    await page.waitForTimeout(200);
    after = await activeOnDashboard(page);
  }
  check('Dashboard active members goes up by 1 after adding a member', after === before + 1, `${before} → ${after}`);
  await sideLink(page, 'Members').click();
  await page.getByRole('searchbox', { name: 'Search name or phone' }).fill('Testwala');
  await page.getByRole('link', { name: 'Zara Testwala' }).waitFor();
  check('New member appears in the Members table', true);
  await context.close();
}

// 20. Renew from Renewals with a plan switch; receipt page; void & redo; public receipt.
{
  const { page, context } = await open('pulse', '/renewals');
  const row = page.locator('tbody tr').first();
  const name = (await row.locator('a').first().textContent()).trim();
  await row.getByRole('button', { name: /^Renew / }).click();
  const drawer = page.getByRole('dialog', { name: 'Take payment' });
  await drawer.getByRole('radio', { name: 'Renew / extend', checked: true }).waitFor();
  await drawer.getByLabel('Plan').selectOption('quarterly');
  check('Switching plan previews 90 days added', await drawer.getByText(/90 days added/).isVisible(), name);
  check('Switching plan is called out', await drawer.getByText(/Switching from/).isVisible());
  await drawer.getByRole('button', { name: /^Collect ₹/ }).click();
  await drawer.getByText(/active until/).waitFor();
  check('Renewal confirms the new end date', true);
  await drawer.getByRole('link', { name: 'View receipt' }).click();
  await page.waitForURL(/\/receipts\/rc-/);
  const doc = page.getByRole('article', { name: /^Receipt [A-Z]+\// });
  await doc.waitFor();
  check('Receipt page shows the quarterly term', await doc.getByText('Quarterly membership').isVisible());
  check('Receipt has Print and WhatsApp actions', (await page.getByRole('button', { name: 'Print / Save PDF' }).count()) === 1 && (await page.getByRole('link', { name: 'Send on WhatsApp' }).count()) === 1);
  await page.getByRole('button', { name: 'Void & redo' }).click();
  await page.getByRole('button', { name: 'Void and redo' }).click();
  await page.getByRole('dialog', { name: 'Take payment' }).waitFor();
  check('Void & redo reopens Take payment for the member', await page.getByRole('dialog', { name: 'Take payment' }).getByText(name).isVisible());
  await page.keyboard.press('Escape');
  check('Voided receipt is stamped VOID and keeps its number', await page.getByRole('article', { name: /\(void\)$/ }).isVisible());
  await page.goto(url('pulse', '/r/r-p5'));
  await page.getByRole('article', { name: /^Receipt [A-Z]+\// }).waitFor();
  check('Public receipt link opens without the admin sidebar', (await page.getByRole('navigation', { name: 'Main' }).count()) === 0);
  await page.goto(url('pulse', '/r/nope'));
  check('Invalid public receipt link says so', await page.getByText('This receipt link isn’t valid').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.goto(url('pulse', '/members/m010'));
  await page.getByRole('heading', { name: 'Membership' }).waitFor();
  check('Member page has one Take payment button (no Renew / Record payment)', (await page.getByRole('button', { name: 'Take payment' }).count()) === 1 && (await page.getByRole('button', { name: 'Renew', exact: true }).count()) === 0 && (await page.getByRole('link', { name: 'Record payment' }).count()) === 0);
  await context.close();
}

// 21. Front-desk check-in (also from the dashboard quick action).
{
  const { page, context } = await open('pulse');
  await page.goto(url('pulse', '/attendance'));
  await page.getByRole('button', { name: 'Check in a member' }).click();
  await page.waitForURL(/action=checkin/);
  const drawer = page.getByRole('dialog', { name: 'Check in a member' });
  await drawer.getByText('Checked in today').waitFor();
  const search = drawer.getByRole('searchbox', { name: 'Find member by name or phone' });
  await search.fill('zzzz');
  check('Check-in shows a not-found message', await drawer.getByText('No member found').isVisible());
  await search.fill('aarav');
  const first = drawer.getByRole('button', { name: /^Check in / }).first();
  const who = (await first.getAttribute('aria-label')).replace('Check in ', '');
  await first.click();
  await drawer.getByText(new RegExp(`${who} checked in at`)).waitFor();
  check('Check-in confirms the visit', true, who);
  await search.fill(who);
  await drawer.getByRole('button', { name: `Check in ${who}` }).click();
  check('A repeat check-in inside 2 hours is refused', await drawer.getByText(/already checked in at/).waitFor({ timeout: 4000 }).then(() => true, () => false));
  await page.keyboard.press('Escape');
  await page.waitForURL((u) => !u.searchParams.has('action'));
  await context.close();
}

// 22. Quick actions respect flags.
{
  const { page, context } = await open('zenflow');
  check('Dashboard has Add member and no attendance content (hidden for now)', (await page.getByRole('link', { name: /^Add member/ }).count()) === 1 && (await page.getByRole('link', { name: /^Check in/ }).count()) === 0 && (await page.getByText(/Check-ins today|Attendance this week/).count()) === 0);
  check('Attendance is not in the sidebar (hidden for now)', (await sideLink(page, 'Attendance').count()) === 0);
  await page.goto(url('zenflow', '/attendance'));
  await page.getByRole('main').waitFor();
  check('Attendance page still works by URL, with its Check in a member button', await page.getByRole('button', { name: 'Check in a member' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

// ---------- Step B: lead capture form ----------
// 23. Build the form, share it, submit from another tab, see the lead arrive live.
{
  const { page: admin, context } = await open('ironpeak', '/inquiries?tab=form');
  await admin.getByRole('heading', { name: 'Share your form' }).waitFor();
  check('Lead form link points at /join/ironpeak', (await admin.getByText(/\/join\/ironpeak$/).count()) === 1);
  check('QR code is generated', await admin.getByRole('img', { name: /QR code/ }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await admin.getByRole('radiogroup', { name: 'Email: ask?' }).getByRole('radio', { name: 'Required' }).click();
  await admin.getByLabel('Headline').fill('Train with Iron Peak');
  await admin.getByRole('button', { name: 'Save form' }).click();
  check('Saving the form confirms', await admin.getByText('Saved. The live form is updated.').waitFor({ timeout: 5000 }).then(() => true, () => false));

  const visitor = await context.newPage();
  visitor.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`join: ${m.text()}`));
  await visitor.goto(url('ironpeak', '/join/ironpeak?src=instagram'));
  await visitor.getByRole('heading', { name: 'Train with Iron Peak' }).waitFor();
  check('Public form shows the saved headline, without admin chrome', (await visitor.getByRole('navigation', { name: 'Main' }).count()) === 0);
  await visitor.getByRole('button', { name: 'Send' }).click();
  check('Public form validates name, phone and the required email', (await visitor.getByText('Please enter your name').isVisible()) && (await visitor.getByText('This is required').count()) >= 1);
  await visitor.getByLabel('Your name').fill('Nova Lead');
  await visitor.getByLabel('Mobile number').fill('98111 22334');
  await visitor.getByLabel('Email').fill('nova@example.com');
  await visitor.getByRole('button', { name: 'Send' }).click();
  check('Public form thanks the visitor', await visitor.getByRole('heading', { name: 'Thank you!' }).waitFor({ timeout: 5000 }).then(() => true, () => false));

  await admin.getByRole('link', { name: /^Inquiries/ }).first().click();
  await admin.getByRole('link', { name: 'Nova Lead' }).waitFor({ timeout: 8000 });
  const row = admin.locator('tbody tr').filter({ hasText: 'Nova Lead' });
  check('Submission arrives live in the admin tab, marked "New from form"', (await row.getByText('New from form').count()) === 1);
  check('Source shows the channel', (await row.textContent()).includes('Lead form · Instagram'));
  await admin.getByRole('link', { name: 'Nova Lead' }).click();
  await admin.getByRole('heading', { name: 'Answers from the form' }).waitFor();
  check('Inquiry shows the form answers', await admin.getByText('nova@example.com').isVisible());
  await admin.getByRole('radiogroup', { name: 'Inquiry status' }).getByRole('radio', { name: 'Follow-up' }).click();
  await admin.waitForTimeout(600);
  // Navigate inside the app: a full reload would reset this tab's in-memory demo data.
  await admin.getByRole('link', { name: 'Inquiries', exact: true }).first().click();
  await admin.getByRole('button', { name: /^From form/ }).click();
  await admin.locator('tbody tr').filter({ hasText: 'Nova Lead' }).waitFor();
  const after = admin.locator('tbody tr').filter({ hasText: 'Nova Lead' });
  const afterText = await after.textContent();
  check('Opened lead is no longer "New from form" and keeps its status', (await after.getByText('New from form').count()) === 0 && afterText.includes('Follow-up'), afterText);
  await context.close();
}

// 24. Lead form gating and wrong links.
{
  const { page, context } = await open('ironpeak', '/join/pulse');
  check('A link for another gym is refused', await page.getByText('This form isn’t available').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.goto(url('zenflow', '/join/zenflow'));
  check('Starter gym (no Inquiries) has no public form', await page.getByText('This form isn’t available').waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.goto(url('localhost', '/join/pulse'));
  check('/join/<gym> picks the gym on any host', await page.getByText('Pulse Athletics').first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.goto(url('ironpeak', '/inquiries/new'));
  await page.getByLabel('Name').fill('Desk Walkin');
  await page.getByLabel('Phone').fill('+91 97777 66666');
  await page.getByRole('button', { name: 'Add inquiry' }).click();
  await page.getByRole('link', { name: 'Open inquiry' }).click();
  check('Manually added inquiry is saved and opens', await page.getByRole('heading', { name: 'Desk Walkin' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

// ---------- Step C: referrals ----------
// 25. Reward a ready referral; dashboard tile; referral link on the member page and the public form.
{
  const { page, context } = await open('ironpeak');
  const tile = page.getByRole('link', { name: /Referrals? to reward/ });
  check('Dashboard shows "Referrals to reward"', await tile.isVisible());
  const before = await firstNumber(tile.locator('span').nth(2));
  await tile.click();
  await page.waitForURL(/\/referrals/);
  const firstReward = page.getByRole('button', { name: /^Reward / }).first();
  await firstReward.waitFor();
  const who = (await firstReward.getAttribute('aria-label')).replace('Reward ', '');
  await firstReward.click();
  const drawer = page.getByRole('dialog', { name: 'Reward referral' });
  await drawer.getByRole('radiogroup', { name: 'Days quick pick' }).getByRole('radio', { name: '60' }).click();
  check('Reward drawer previews the new end date', await drawer.getByText(/Added now: membership ends|saved and added when they next renew/).isVisible());
  await drawer.getByRole('button', { name: 'Give reward' }).click();
  await drawer.getByText(`${who} rewarded`).waitFor();
  check('Rewarding confirms and offers a WhatsApp thank-you', (await drawer.getByRole('link', { name: /^Tell .* on WhatsApp/ }).count()) === 1, who);
  await drawer.getByRole('button', { name: 'Done' }).click();
  await page.waitForFunction((n) => {
    const t = [...document.querySelectorAll('nav[aria-label="Referral views"] a')].find((a) => a.textContent.startsWith('To reward'));
    return t && Number(t.textContent.replace(/\D/g, '')) === n;
  }, before - 1, { timeout: 5000 }).then(() => check('"To reward" drops by one', true, `${before} → ${before - 1}`), () => check('"To reward" drops by one', false));
  await page.getByRole('link', { name: 'Top referrers' }).click();
  check('Top referrers lists members', (await page.locator('tbody tr').count()) > 0);

  await page.goto(url('ironpeak', '/members/m020'));
  const refCard = page.getByRole('region', { name: 'Referrals' });
  await page.getByRole('heading', { name: 'Referrals' }).waitFor();
  const code = (await page.getByText(/Personal link · code/).textContent()).match(/code\s*([A-Z0-9]+)/)[1];
  check('Member page shows a personal referral code and link', !!code && (await page.getByRole('button', { name: 'Copy link' }).count()) >= 1, code);
  void refCard;
  await page.goto(url('ironpeak', `/join/ironpeak?ref=${code}`));
  check('Public form greets the referred person by the referrer’s name', await page.getByText(/invited you\.$/).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

// 26. Referred inquiry → convert to member → first payment → ready to reward.
{
  const { page, context } = await open('pulse', '/inquiries/new');
  await page.getByLabel('Name').fill('Ref Friend');
  await page.getByLabel('Phone').fill('+91 95555 44444');
  await page.getByLabel(/Referred by a member/).selectOption({ index: 3 });
  const referrer = (await page.getByLabel(/Referred by a member/).locator('option:checked').textContent()).split(' · ')[0];
  await page.getByRole('button', { name: 'Add inquiry' }).click();
  await page.getByRole('link', { name: 'Open inquiry' }).click();
  await page.getByText(`Referred by`).waitFor();
  check('Inquiry shows who referred them', (await page.getByRole('link', { name: referrer }).count()) === 1, referrer);
  await page.getByRole('link', { name: 'Convert to member' }).click();
  await page.waitForURL(/fromInquiry=/);
  check('Convert prefills the name and the referrer', (await page.getByLabel('First name').inputValue()) === 'Ref' && (await page.getByLabel(/Referred by a member/).locator('option:checked').textContent()).startsWith(referrer));
  await page.getByLabel('Date of birth').fill('1996-06-06');
  await page.getByRole('button', { name: 'Add member' }).click();
  await page.waitForURL(/\/members\/m\d+$/);
  await page.getByText(`Joined through ${referrer}`).waitFor();
  check('New member shows "Joined through <referrer>"', true);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Referrals', exact: true }).click();
  // Paid in full when they joined, so they're straight in the "To reward" queue.
  const row = page.locator('tbody tr').filter({ hasText: 'Ref Friend' });
  await row.waitFor();
  check('Paid on joining, so the referral is ready to reward', (await row.getByRole('button', { name: `Reward ${referrer}` }).count()) === 1);
  await context.close();
}

// 27. Starter gym: Referrals is a Pro upsell.
{
  const { page, context } = await open('zenflow', '/referrals');
  check('Starter: /referrals shows ProLock', await page.getByRole('heading', { name: 'Referral program is part of Pro' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  check('Starter: Referrals is in the nav with a lock', (await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Referrals (Pro)' }).count()) === 1);
  await context.close();
}

// ---------- Step D: offers ----------
// 28. Create an offer, send it (click-to-send), redeem it in Take payment.
{
  const { page, context } = await open('ironpeak', '/offers');
  // Never actually open WhatsApp from tests.
  await context.route(/https:\/\/wa\.me\/.*/, (r) => r.fulfill({ status: 200, body: 'ok' }));
  await page.getByRole('heading', { name: /^Active/ }).waitFor();
  check('Offers page groups Active / Scheduled / Ended', (await page.getByRole('heading', { name: /^Active/ }).count()) === 1 && (await page.getByRole('heading', { name: /^Scheduled/ }).count()) === 1 && (await page.getByRole('heading', { name: /^Ended/ }).count()) === 1);
  await page.getByRole('link', { name: 'New offer' }).click();
  await page.getByLabel('Name').fill('Flash 10% off');
  await page.getByLabel('Percent off').fill('10');
  check('Code is suggested from the name', (await page.getByLabel('Code').inputValue()) === 'FLASH10');
  check('Message preview fills the placeholders', await page.getByLabel('Message preview').getByText(/Hi Riya!.*10% off.*FLASH10/).isVisible());
  await page.getByRole('button', { name: 'Create offer' }).click();
  await page.waitForURL(/\/offers\/of\d+-/);
  check('New offer opens on its detail page', await page.getByRole('heading', { name: 'Flash 10% off' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await page.getByRole('radio', { name: 'All active' }).click();
  await page.getByText(/^0 of \d+ sent$/).waitFor();
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Send to .* on WhatsApp/ }).first().click();
  await (await popup).close();
  check('Sending marks the person as sent', await page.getByText(/^1 of \d+ sent$/).waitFor({ timeout: 5000 }).then(() => true, () => false));
  check('Sent person now shows "Send again"', (await page.getByRole('link', { name: /^Send again to/ }).count()) === 1);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Renewals', exact: true }).click();
  await page.locator('tbody tr').first().getByRole('button', { name: /^Renew / }).click();
  const drawer = page.getByRole('dialog', { name: 'Take payment' });
  await drawer.getByLabel('Plan').selectOption('quarterly');
  await drawer.getByLabel('Apply offer').selectOption({ label: 'NEWYEAR20 · 20% off' });
  check('Applying an offer shows the discount line', await drawer.getByText('Offer NEWYEAR20 · 20% off').isVisible());
  check('Total drops to ₹3,200', (await drawer.getByRole('button', { name: /^Collect/ }).textContent()).includes('3,200'));
  await drawer.getByRole('button', { name: /^Collect/ }).click();
  await drawer.getByRole('link', { name: 'View receipt' }).click();
  await page.getByRole('article').waitFor();
  check('Receipt shows the offer and the discount', (await page.getByRole('article').getByText('Offer NEWYEAR20 · 20% off').count()) === 1 && (await page.getByRole('article').getByText('Discounts').count()) === 1);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Offers', exact: true }).click();
  const card = page.getByRole('link', { name: /^New Year 20% off/ });
  await card.waitFor();
  check('Offer card counts the use', (await card.textContent()).includes('Used1'));
  await context.close();
}

// 29. Starter: Offers is a Pro upsell.
{
  const { page, context } = await open('zenflow', '/offers');
  check('Starter: /offers shows ProLock', await page.getByRole('heading', { name: 'Offers is part of Pro' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

// ---------- Step E: store & inventory ----------
// 30. Sell, receipt, stock drops; on-account; restock; low-stock tile; add product.
{
  const { page, context } = await open('pulse');
  const tile = page.getByRole('link', { name: /Products? low on stock/ });
  check('Dashboard shows a low-stock tile', await tile.isVisible());
  await tile.click();
  await page.waitForURL(/\/store\/products\?filter=low/);
  await page.locator('tbody tr').first().waitFor();
  check('Low-stock link opens the filtered inventory', (await page.locator('tbody tr').count()) >= 2);

  await page.getByRole('link', { name: 'Sell', exact: true }).click();
  await page.getByRole('button', { name: /^Add Protein bar/ }).waitFor();
  check('Out-of-stock products can’t be added', await page.getByRole('button', { name: /^Add Gym T-shirt.*out of stock/ }).isDisabled());
  const barLabel = await page.getByRole('button', { name: /^Add Protein bar/ }).getAttribute('aria-label');
  const stockBefore = Number(barLabel.match(/(\d+) in stock/)[1]);
  await page.getByRole('button', { name: /^Add Protein bar/ }).click();
  await page.getByRole('button', { name: /^Add Protein bar/ }).click();
  await page.getByRole('button', { name: 'One more Protein bar' }).click();
  check('Cart counts quantities', (await page.getByLabel('3 Protein bar').count()) === 1);
  await page.getByLabel('Discount (₹, optional)').fill('60');
  check('Total applies the discount', (await page.getByRole('button', { name: /^Complete sale/ }).textContent()).includes('300'));
  await page.getByRole('button', { name: /^Complete sale/ }).click();
  await page.getByText(/^Sale complete · ₹300/).waitFor();
  await page.getByRole('link', { name: 'View receipt' }).click();
  await page.getByRole('article').waitFor();
  check('Store receipt lists the item and discount', (await page.getByRole('article').getByText(/Protein bar \(single bar\) × 3/).count()) === 1 && (await page.getByRole('article').getByText('Store sale').count()) === 1);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Store', exact: true }).click();
  await page.getByRole('link', { name: 'Products', exact: true }).click();
  const row = page.locator('tbody tr').filter({ hasText: 'Protein bar' });
  await row.waitFor();
  check('Stock drops by the quantity sold', (await row.textContent()).includes(`${stockBefore - 3} in stock`), `${stockBefore} → ${stockBefore - 3}`);

  await page.getByRole('button', { name: 'Restock Gym T-shirt' }).click();
  const drawer = page.getByRole('dialog', { name: 'Restock' });
  await drawer.getByLabel('Quantity received').fill('12');
  check('Restock previews the new stock', await drawer.getByText('Stock goes from 0 to 12').isVisible());
  await drawer.getByRole('button', { name: 'Add stock' }).click();
  await page.locator('tbody tr').filter({ hasText: 'Gym T-shirt' }).filter({ hasText: '12 in stock' }).waitFor({ timeout: 5000 });
  check('Restocked product is back in stock', true);

  await page.getByRole('link', { name: 'Sell', exact: true }).click();
  await page.getByRole('button', { name: /^Add Peanut butter/ }).click();
  await page.getByRole('radiogroup', { name: 'Customer' }).getByRole('radio', { name: 'Member' }).click();
  await page.getByLabel('Member', { exact: true }).selectOption({ index: 5 });
  await page.getByRole('checkbox', { name: /Add to member’s balance/ }).check();
  await page.getByRole('button', { name: /^Add ₹449 to balance/ }).click();
  check('On-account sale confirms it went on the balance', await page.getByText(/₹449 added to .*’s balance/).waitFor({ timeout: 5000 }).then(() => true, () => false));

  await page.getByRole('link', { name: 'Products', exact: true }).click();
  await page.getByRole('link', { name: 'Add product' }).click();
  await page.getByLabel('Name').fill('Oat cookies');
  await page.getByLabel('Selling price (₹)').fill('80');
  await page.getByLabel('Cost price (₹, optional)').fill('50');
  check('Product form shows the margin', await page.getByText('38% margin · ₹30 per unit').isVisible());
  await page.getByLabel('Opening stock').fill('20');
  await page.getByRole('button', { name: 'Add product' }).click();
  await page.waitForURL(/\/store\/products\/pr/);
  check('New product opens with its opening stock', await page.getByText('20 in stock').first().waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

// 31. Starter: Store is a Pro upsell.
{
  const { page, context } = await open('zenflow', '/store');
  check('Starter: /store shows ProLock', await page.getByRole('heading', { name: 'Store & inventory is part of Pro' }).waitFor({ timeout: 5000 }).then(() => true, () => false));
  await context.close();
}

await browser.close();
console.log(results.join('\n'));
if (problems.length) console.log('\nConsole problems:\n' + problems.join('\n'));
else console.log('\nNo console errors or warnings.');
process.exit(results.some((r) => r.startsWith('FAIL')) || problems.length ? 1 : 0);
