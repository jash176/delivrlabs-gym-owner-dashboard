/** Mirrors mobile `src/services/config-service.ts` — keep behaviour identical. */
import type { GymConfig, GymId } from '@shared/config/gym-config.types';
import { demoGym, FALLBACK_CONFIG } from '@shared/config/gyms';

import { latency } from './network';

const lastGood = new Map<string, GymConfig>();

export class ConfigError extends Error {}

/**
 * Fetch a gym's runtime config (branding, plan, feature overrides).
 * TODO: replace with `GET /gyms/:id/config` once the API exists.
 */
export async function fetchGymConfig(gymId: GymId, opts: { forceError?: boolean } = {}): Promise<GymConfig> {
  await latency(600);
  if (opts.forceError) throw new ConfigError('Could not reach the server. Check your connection and try again.');
  const config = demoGym(gymId);
  if (!config) throw new ConfigError(`Unknown gym "${gymId}"`);
  const copy: GymConfig = { ...config, featureOverrides: { ...config.featureOverrides } };
  lastGood.set(gymId, copy);
  return copy;
}

/** Remember a config fetched elsewhere (web: from the database) for the offline fallback. */
export function cacheConfig(gymId: GymId, config: GymConfig) {
  lastGood.set(gymId, config);
}

/** Last config fetched successfully this session, if any. */
export function getCachedConfig(gymId: GymId): GymConfig | undefined {
  return lastGood.get(gymId);
}

/** Config to keep the app usable when offline: cached if possible, else neutral. */
export function getOfflineConfig(gymId: GymId): { config: GymConfig; source: 'cache' | 'fallback' } {
  const cached = lastGood.get(gymId);
  return cached ? { config: cached, source: 'cache' } : { config: FALLBACK_CONFIG, source: 'fallback' };
}
