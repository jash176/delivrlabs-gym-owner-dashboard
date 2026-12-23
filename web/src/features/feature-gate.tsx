import type { ReactNode } from 'react';

import type { FeatureKey } from '@shared/features/feature-keys';

import { ProLock } from '@/components/ui/pro-lock';

import { useFeature } from './use-feature';

/**
 * Render children only when `feature` is enabled. Locked → a compact ProLock
 * (or `fallback`, when given). Hidden → nothing.
 */
export function FeatureGate({ feature, fallback, children }: { feature: FeatureKey; fallback?: ReactNode; children: ReactNode }) {
  const access = useFeature(feature);
  if (access.enabled) return <>{children}</>;
  if (access.hidden) return null;
  if (fallback !== undefined) return <>{fallback}</>;
  return <ProLock feature={feature} compact />;
}
