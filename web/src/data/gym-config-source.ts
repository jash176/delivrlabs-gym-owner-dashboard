/** Gym branding, plan and features from the public `gym_public_config` view (no login needed). */
import type { ColorMode, DisplayFont, GymConfig, GymContact, Plan } from '@shared/config/gym-config.types';
import type { FeatureOverrides } from '@shared/features/resolve-features';
import { cacheConfig, ConfigError } from '@shared/services/config-service';

import type { Database } from './database.types';
import { supabase } from './supabase-client';

/** The gym doesn't exist or has been suspended: not a network problem, so no retry/offline. */
export class GymUnavailableError extends ConfigError {}

type Row = Database['public']['Views']['gym_public_config']['Row'];

export function toGymConfig(r: Row): GymConfig {
  const contact = (r.contact ?? {}) as Partial<GymContact>;
  return {
    id: r.slug!,
    name: r.name!,
    shortName: r.short_name!,
    logo: { monogram: r.monogram!, ...(r.logo_url ? { uri: r.logo_url } : {}) },
    colors: { primary: r.primary_color!, accent: r.accent_color! },
    mode: r.mode as ColorMode,
    currency: r.currency ?? 'INR',
    locale: r.locale ?? 'en-IN',
    timezone: r.timezone ?? 'Asia/Kolkata',
    contact: { phone: '', whatsapp: '', email: '', address: '', instagram: '', ...contact },
    plan: r.plan as Plan,
    featureOverrides: (r.feature_overrides ?? {}) as FeatureOverrides,
    typography: { display: r.display_font as DisplayFont },
    shape: { radius: r.radius ?? 12 },
    tagline: r.tagline ?? '',
  };
}

export async function fetchGymConfigFromDb(slug: string): Promise<GymConfig> {
  let res;
  try {
    res = await supabase().from('gym_public_config').select('*').eq('slug', slug).maybeSingle();
  } catch {
    throw new ConfigError('Could not reach the server. Check your connection and try again.');
  }
  if (res.error) throw new ConfigError('Could not reach the server. Check your connection and try again.');
  if (!res.data || res.data.status !== 'active') throw new GymUnavailableError('This gym isn’t available');
  const config = toGymConfig(res.data);
  cacheConfig(slug, config);
  return config;
}
