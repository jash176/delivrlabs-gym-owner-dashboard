import { describe, expect, it } from 'vitest';

import { OWNER_FEATURES, PLAN_DEFAULTS } from '@shared/features/feature-keys';
import { resolveFeature, resolveFeatures } from '@shared/features/resolve-features';
import { FALLBACK_CONFIG } from '@shared/config/gyms';

const STARTER_OWNER = ['owner_fees', 'owner_attendance', 'owner_renewals', 'owner_birthdays'];

describe('resolveFeatures', () => {
  it('STARTER enables fees, attendance, renewals, birthdays and locks the rest', () => {
    const s = resolveFeatures('STARTER', {});
    for (const k of OWNER_FEATURES) expect(s[k]).toBe(STARTER_OWNER.includes(k) ? 'enabled' : 'locked');
  });

  it('PRO enables every owner feature', () => {
    const s = resolveFeatures('PRO', {});
    for (const k of OWNER_FEATURES) expect(s[k]).toBe('enabled');
  });

  it('an override of true enables a locked feature', () => {
    expect(resolveFeature('owner_events', 'STARTER', { owner_events: true })).toBe('enabled');
  });

  it('an override of false hides an included feature (both plans)', () => {
    expect(resolveFeature('owner_fees', 'STARTER', { owner_fees: false })).toBe('hidden');
    expect(resolveFeature('owner_events', 'PRO', { owner_events: false })).toBe('hidden');
    expect(resolveFeature('owner_events', 'STARTER', { owner_events: false })).toBe('hidden');
  });

  it('keeps client keys in the table so it matches the backend', () => {
    expect(Object.keys(PLAN_DEFAULTS.PRO)).toContain('client_streak');
  });

  it('FALLBACK_CONFIG hides every Pro-only owner feature', () => {
    const s = resolveFeatures(FALLBACK_CONFIG.plan, FALLBACK_CONFIG.featureOverrides);
    for (const k of OWNER_FEATURES) expect(s[k]).toBe(STARTER_OWNER.includes(k) ? 'enabled' : 'hidden');
  });
});
