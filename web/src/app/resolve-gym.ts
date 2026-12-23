import type { GymId } from '@shared/config/gym-config.types';
import { GYM_IDS } from '@shared/config/gyms';

export const DEFAULT_GYM: GymId = 'iron-peak';

/** `iron-peak` → `ironpeak`: the subdomain each gym is served from. */
export const subdomainFor = (id: GymId) => id.replace(/-/g, '');

const isGymId = (v: string | null | undefined): v is GymId => !!v && (GYM_IDS as string[]).includes(v);

/**
 * Which gym this tab belongs to. Order: subdomain (`pulse.localhost`), then a public
 * link's path (`/join/pulse`), then `?gym=`, then the `VITE_GYM_ID` build default, then Iron Peak.
 */
export function resolveGymId(input: { hostname: string; search: string; pathname?: string; envGymId?: string }): GymId {
  const sub = input.hostname.split('.')[0]?.toLowerCase();
  const bySub = GYM_IDS.find((id) => input.hostname.includes('.') && subdomainFor(id) === sub);
  if (bySub) return bySub;

  const joinSlug = input.pathname?.match(/^\/join\/([^/?#]+)/)?.[1]?.toLowerCase();
  const byPath = GYM_IDS.find((id) => subdomainFor(id) === joinSlug || id === joinSlug);
  if (byPath) return byPath;

  const param = new URLSearchParams(input.search).get('gym');
  if (isGymId(param)) return param;
  const byParamSub = GYM_IDS.find((id) => subdomainFor(id) === param);
  if (byParamSub) return byParamSub;

  if (isGymId(input.envGymId)) return input.envGymId;
  return DEFAULT_GYM;
}
