import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { GymConfig } from '@shared/config/gym-config.types';
import type { FeatureKey } from '@shared/features/feature-keys';
import { resolveFeatures, type FeatureState } from '@shared/features/resolve-features';

const FeatureContext = createContext<Record<FeatureKey, FeatureState> | null>(null);

/** Resolves every flag once per config. The web app is owner-only, so there is no role. */
export function FeatureProvider({ config, children }: { config: GymConfig; children: ReactNode }) {
  const { plan, featureOverrides } = config;
  const states = useMemo(() => resolveFeatures(plan, featureOverrides), [plan, featureOverrides]);
  return <FeatureContext.Provider value={states}>{children}</FeatureContext.Provider>;
}

export function useFeatureStates(): Record<FeatureKey, FeatureState> {
  const ctx = useContext(FeatureContext);
  if (!ctx) throw new Error('useFeature must be used inside <FeatureProvider>');
  return ctx;
}
