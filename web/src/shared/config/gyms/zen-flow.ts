/** Mirrors mobile `src/config/gyms/zen-flow.ts` — keep behaviour identical. */
import type { GymConfig } from '../gym-config.types';

export const zenFlow: GymConfig = {
  id: 'zen-flow',
  name: 'Zen Flow Studio',
  shortName: 'Zen Flow',
  logo: { monogram: 'ZF' },
  colors: { primary: '#6B8F71', accent: '#D8C3A5' },
  mode: 'light',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  contact: {
    phone: '+91 80 4110 2233',
    whatsapp: '+91 99000 44556',
    email: 'namaste@zenflow.studio',
    address: '14, 12th Main, Indiranagar, Bengaluru 560038',
    instagram: '@zenflowstudio',
  },
  plan: 'STARTER',
  featureOverrides: {},
  typography: { display: 'fraunces' },
  shape: { radius: 20 },
  tagline: 'Breathe. Move. Return.',
};
