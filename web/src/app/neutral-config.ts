import type { GymConfig } from '@shared/config/gym-config.types';
import { FALLBACK_CONFIG } from '@shared/config/gyms';

/** The product's own look: shared sign-in, gym picker and platform admin (before any gym is chosen). */
export const NEUTRAL_CONFIG: GymConfig = { ...FALLBACK_CONFIG, id: 'gym-admin', name: 'Gym Admin', shortName: 'Gym Admin', logo: { monogram: 'GA' }, featureOverrides: {} };
export const NEUTRAL_BRAND = { name: 'Gym Admin', monogram: 'GA', subtitle: 'Sign in to your gym' };
