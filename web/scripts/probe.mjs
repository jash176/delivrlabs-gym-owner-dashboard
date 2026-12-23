// Quick probe: open a URL, collect console errors/warnings, screenshot.
import { chromium } from 'playwright';

const [url = 'http://localhost:5180/', out = 'screenshots/probe.png', w = '1440', h = '900', scheme = 'light'] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, colorScheme: scheme });
const logs = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(2200);
await page.screenshot({ path: out, fullPage: true });
console.log(JSON.stringify({ url, title: await page.title(), finalUrl: page.url(), logs }, null, 2));
await browser.close();
