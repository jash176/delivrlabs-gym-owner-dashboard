/** Mirrors mobile `src/features/resolve-features.ts` — keep behaviour identical. */
import type { Plan } from '@shared/config/gym-config.types';

import { ALL_FEATURES, PLAN_DEFAULTS, type FeatureKey } from './feature-keys';

/**
 * - `enabled`: available to the gym.
 * - `locked`: not in the plan and not overridden (owner sees an upsell).
 * - `hidden`: explicitly switched off by an override.
 */
export type FeatureState = 'enabled' | 'locked' | 'hidden';

export type FeatureOverrides = Partial<Record<FeatureKey, boolean>>;

/** Overrides win in both directions; otherwise the plan default decides. */
export function resolveFeature(key: FeatureKey, plan: Plan, overrides: FeatureOverrides): FeatureState {
  const override = overrides[key];
  if (override === true) return 'enabled';
  if (override === false) return 'hidden';
  return PLAN_DEFAULTS[plan][key] ? 'enabled' : 'locked';
}

export function resolveFeatures(plan: Plan, overrides: FeatureOverrides): Record<FeatureKey, FeatureState> {
  const out = {} as Record<FeatureKey, FeatureState>;
  for (const key of ALL_FEATURES) out[key] = resolveFeature(key, plan, overrides);
  return out;
}
