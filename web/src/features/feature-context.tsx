import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { GymConfig } from '@shared/config/gym-config.types';
import type { FeatureKey } from '@shared/features/feature-keys';
import { resolveFeatures, type FeatureState } from '@shared/features/resolve-features';

const FeatureContext = createContext<Record<FeatureKey, FeatureState> | null>(null);

/**
 * Resolves every flag once per config. Front-desk staff never see revenue analytics, whatever
 * the plan: the same `hidden` state an override gives, so every gate already handles it.
 */
export function FeatureProvider({ config, role = 'owner', children }: { config: GymConfig; role?: 'owner' | 'front_desk' | null; children: ReactNode }) {
  const { plan, featureOverrides } = config;
  const states = useMemo(() => {
    const s = resolveFeatures(plan, featureOverrides);
    if (role === 'front_desk') s.owner_revenue_analytics = 'hidden';
    return s;
  }, [plan, featureOverrides, role]);
  return <FeatureContext.Provider value={states}>{children}</FeatureContext.Provider>;
}

export function useFeatureStates(): Record<FeatureKey, FeatureState> {
  const ctx = useContext(FeatureContext);
  if (!ctx) throw new Error('useFeature must be used inside <FeatureProvider>');
  return ctx;
}
