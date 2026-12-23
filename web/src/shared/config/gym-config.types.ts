/** Mirrors mobile `src/config/gym-config.types.ts` — keep behaviour identical. */
import type { FeatureKey } from '@shared/features/feature-keys';

export type Plan = 'STARTER' | 'PRO';
export type Role = 'OWNER' | 'CLIENT';
export type ColorMode = 'light' | 'dark' | 'system';
export type DisplayFont = 'archivo-black' | 'fraunces' | 'space-grotesk' | 'system';

export type GymId = 'iron-peak' | 'zen-flow' | 'pulse';

export interface GymContact {
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  instagram: string;
}

export interface GymConfig {
  id: string;
  name: string;
  shortName: string;
  logo: {
    /** Remote/bundled logo. TODO: real artwork from the backend. */
    uri?: string;
    /** 1–2 letters shown when no logo image is available. */
    monogram: string;
  };
  colors: { primary: string; accent: string };
  mode: ColorMode;
  currency: string;
  locale: string;
  timezone: string;
  contact: GymContact;
  plan: Plan;
  featureOverrides: Partial<Record<FeatureKey, boolean>>;
  typography: { display: DisplayFont };
  /** Base corner radius; gives each gym a distinct shape language beyond colour. */
  shape: { radius: number };
  /** Short tagline shown on the splash and empty states. */
  tagline: string;
}
