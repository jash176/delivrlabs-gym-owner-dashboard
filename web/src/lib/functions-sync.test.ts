import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { memberStatus } from '@shared/services/derive';
import type { MemberRow } from '@shared/services/mock/db';

// @ts-expect-error plain .mjs script without types
import { expected, outDir } from '../../scripts/sync-functions-shared.mjs';

import { addDaysISO } from './dates';
import { memberStatusOn } from './member-status';

describe('Edge Function copies of the business rules', () => {
  it('are up to date (run `npm run functions:sync`)', () => {
    for (const [name, code] of Object.entries(expected() as Record<string, string>)) {
      expect(readFileSync(join(outDir, name), 'utf8'), name).toBe(code);
    }
  });

  it('member status matches the shared derive rules', () => {
    const today = '2026-12-24';
    for (let d = -60; d <= 30; d++) {
      const endOn = addDaysISO(today, d);
      expect(memberStatusOn(endOn, today)).toBe(memberStatus({ endOn } as MemberRow, today));
    }
  });
});
