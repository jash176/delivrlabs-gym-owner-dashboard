/** Mirrors mobile `src/config/gyms/iron-peak.ts` — keep behaviour identical. */
import type { GymConfig } from '../gym-config.types';

export const ironPeak: GymConfig = {
  id: 'iron-peak',
  name: 'Iron Peak Fitness',
  shortName: 'Iron Peak',
  logo: { monogram: 'IP' },
  colors: { primary: '#FF5A1F', accent: '#8A97A6' },
  mode: 'dark',
  currency: 'INR',
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  contact: {
    phone: '+91 98200 11223',
    whatsapp: '+91 98200 11223',
    email: 'hello@ironpeak.fit',
    address: '2nd Floor, Lotus Arcade, Andheri West, Mumbai 400058',
    instagram: '@ironpeakfitness',
  },
  plan: 'PRO',
  featureOverrides: {},
  typography: { display: 'archivo-black' },
  shape: { radius: 6 },
  tagline: 'Lift heavy. Show up.',
};
