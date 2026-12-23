import type { ReactNode } from 'react';
import { Navigate } from 'react-router';

import type { FeatureKey } from '@shared/features/feature-keys';

import { ProLock } from '@/components/ui/pro-lock';

import { useFeature } from './use-feature';

/**
 * Guard for a whole route so typing a gated URL can't bypass flags.
 * Locked → full-page ProLock. Hidden → redirect home.
 */
export function FeatureRoute({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const access = useFeature(feature);
  if (access.enabled) return <>{children}</>;
  if (access.locked) return <ProLock feature={feature} />;
  return <Navigate to="/" replace />;
}
