import { OWNER_FEATURES, type FeatureKey, type OwnerFeatureKey } from '@shared/features/feature-keys';
import type { FeatureState } from '@shared/features/resolve-features';

import { useFeatureStates } from './feature-context';

export type FeatureAccess = {
  enabled: boolean;
  /** Not in the plan: always shown as an upsell (owners are the only users). */
  locked: boolean;
  /** Switched off by an override: never rendered. */
  hidden: boolean;
};

const ALWAYS: FeatureAccess = { enabled: true, locked: false, hidden: false };

export function accessFor(state: FeatureState): FeatureAccess {
  return { enabled: state === 'enabled', locked: state === 'locked', hidden: state === 'hidden' };
}

export function useFeature(key: FeatureKey): FeatureAccess {
  return accessFor(useFeatureStates()[key]);
}

/** Resolve many keys at once (nav, grids). `undefined` = not gated. */
export function useFeatureAccess(): (key: FeatureKey | undefined) => FeatureAccess {
  const states = useFeatureStates();
  return (key) => (key ? accessFor(states[key]) : ALWAYS);
}

/** Owner features the current plan doesn't include (for the "More with Pro" summary). */
export function useLockedOwnerFeatures(): OwnerFeatureKey[] {
  const states = useFeatureStates();
  return OWNER_FEATURES.filter((k) => states[k] === 'locked');
}
