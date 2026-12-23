// Dashboard screenshots: 3 gyms (by subdomain) × 2 viewports × light/dark.
/* global document */
// Usage: npm run dev (port 5180) in one terminal, then `npm run screenshots`.
import { mkdirSync } from 'node:fs';

import { chromium } from 'playwright';

const BASE_PORT = process.env.PORT ?? '5180';
const GYMS = ['ironpeak', 'zenflow', 'pulse'];
const SIZES = [
  [1440, 900],
  [1024, 768],
];
const MODES = ['light', 'dark'];
const OUT = 'screenshots';
// Optional paths to capture instead of the dashboard, e.g. `npm run screenshots -- /members /fees`.
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : ['/'];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const problems = [];

for (const path of PAGES) {
for (const gym of GYMS) {
  for (const [width, height] of SIZES) {
    for (const mode of MODES) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: mode, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${gym} ${width} ${mode}: ${m.text()}`));
      page.on('pageerror', (e) => problems.push(`${gym} ${width} ${mode}: ${e.message}`));

      await page.goto(`http://${gym}.localhost:${BASE_PORT}${path}`);
      await page.getByRole('main').waitFor();
      // Force the colour mode through the demo panel, like a reviewer would.
      await page.getByRole('button', { name: 'Demo' }).click();
      await page.getByRole('radiogroup', { name: 'Colour mode' }).getByRole('radio', { name: mode === 'light' ? 'Light' : 'Dark' }).click();
      await page.keyboard.press('Escape');
      if (path === '/') await page.getByRole('heading', { name: /Collected this month|Active members/ }).first().waitFor();
      else await page.locator('main [aria-busy="true"]').first().waitFor({ state: 'detached' }).catch(() => {});
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
      await page.addStyleTag({ content: '[data-demo-fab]{display:none!important}' });
      await page.mouse.move(width - 1, height - 1);
      await page.waitForTimeout(400);
      const slug = path === '/' ? 'dashboard' : path.replace(/^\//, '').replace(/[/?=&]/g, '-');
      const name = `${OUT}/${slug}-${gym}-${width}x${height}-${mode}`;
      await page.screenshot({ path: `${name}.png` });
      // Full length: grow the real viewport (Playwright's fullPage resizes without firing ResizeObserver).
      const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({ width, height: fullHeight });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${name}-full.png` });
      console.log('saved', name);
      await context.close();
    }
  }
}
}

await browser.close();
if (problems.length) {
  console.error('\nConsole problems:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('\nNo console errors or warnings.');
