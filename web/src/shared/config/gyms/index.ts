/** Mirrors mobile `src/config/gyms/index.ts` — keep behaviour identical. */
import type { DemoGymId, GymConfig } from '../gym-config.types';

import { ironPeak } from './iron-peak';
import { pulse } from './pulse';
import { zenFlow } from './zen-flow';

/** Demo fixtures (mock data source). Real gyms come from the database. */
export const GYMS: Record<DemoGymId, GymConfig> = {
  'iron-peak': ironPeak,
  'zen-flow': zenFlow,
  pulse,
};

export const GYM_IDS = Object.keys(GYMS) as DemoGymId[];

export const demoGym = (id: string): GymConfig | undefined => GYMS[id as DemoGymId];

/**
 * Neutral config used when the backend is unreachable and nothing is cached.
 * Every Pro feature is switched off so the app stays usable but conservative.
 */
export const FALLBACK_CONFIG: GymConfig = {
  id: 'fallback',
  name: 'Your Gym',
  shortName: 'Gym',
  logo: { monogram: 'G' },
  colors: { primary: '#3B5BDB', accent: '#868E96' },
  mode: 'system',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  contact: { phone: '', whatsapp: '', email: '', address: '', instagram: '' },
  plan: 'STARTER',
  featureOverrides: {
    owner_revenue_analytics: false,
    owner_reminders: false,
    owner_inquiries: false,
    owner_events: false,
    owner_referrals: false,
    owner_offers: false,
    owner_store: false,
    client_performance: false,
    client_events: false,
    client_referral: false,
  },
  typography: { display: 'system' },
  shape: { radius: 12 },
  tagline: '',
};
