/**
 * Copies the pure business-rule modules the Edge Functions share with the app into
 * supabase/functions/_shared/lib/, rewriting imports for Deno. Run after editing any of them:
 *   npm run functions:sync
 * A unit test (src/lib/functions-sync.test.ts) fails when the copies are out of date.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'supabase/functions/_shared/lib');

export const FILES = {
  'format.ts': 'src/shared/lib/format.ts',
  'hash.ts': 'src/shared/lib/hash.ts',
  'dates.ts': 'src/lib/dates.ts',
  'payment-quote.ts': 'src/lib/payment-quote.ts',
  'offers.ts': 'src/lib/offers.ts',
  'referral-code.ts': 'src/lib/referral-code.ts',
  'member-status.ts': 'src/lib/member-status.ts',
};

const IMPORTS = {
  '@shared/lib/format': './format.ts',
  '@shared/lib/hash': './hash.ts',
  '@shared/services/types': './types.ts',
  './dates': './dates.ts',
};

const header = (src) => `// GENERATED from web/${src} by \`npm run functions:sync\`. Do not edit here.\n`;

export function transform(src, code) {
  let out = code;
  for (const [from, to] of Object.entries(IMPORTS)) out = out.replaceAll(`from '${from}'`, `from '${to}'`);
  return header(src) + out;
}

export const TYPES = `${header('src/shared/services/types.ts')}export type MemberStatus = 'active' | 'expiring' | 'overdue' | 'lapsed';\n`;

export function expected() {
  const files = { 'types.ts': TYPES };
  for (const [name, src] of Object.entries(FILES)) files[name] = transform(src, readFileSync(join(root, src), 'utf8'));
  return files;
}

export const outDir = OUT;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(OUT, { recursive: true });
  for (const [name, code] of Object.entries(expected())) writeFileSync(join(OUT, name), code);
  console.log(`Synced ${Object.keys(FILES).length + 1} files to supabase/functions/_shared/lib`);
}
