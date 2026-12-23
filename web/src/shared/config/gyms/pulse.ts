/** Mirrors mobile `src/config/gyms/pulse.ts` — keep behaviour identical. */
import type { GymConfig } from '../gym-config.types';

export const pulse: GymConfig = {
  id: 'pulse',
  name: 'Pulse Athletics',
  shortName: 'Pulse',
  logo: { monogram: 'P' },
  colors: { primary: '#E6FF00', accent: '#FF2E93' },
  mode: 'system',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  contact: {
    phone: '+91 11 4050 6070',
    whatsapp: '+91 98110 77889',
    email: 'team@pulseathletics.in',
    address: 'Plot 22, Sector 29, Gurugram 122001',
    instagram: '@pulse.athletics',
  },
  plan: 'PRO',
  featureOverrides: {},
  typography: { display: 'space-grotesk' },
  shape: { radius: 14 },
  tagline: 'Train at full volume.',
};
