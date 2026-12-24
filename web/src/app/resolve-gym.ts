import type { GymId } from '@shared/config/gym-config.types';
import { demoGym, GYM_IDS } from '@shared/config/gyms';

export const DEFAULT_GYM: GymId = 'iron-peak';
/** Demo slug for Iron Peak in the database (its subdomain). */
const DEFAULT_SLUG = 'ironpeak';

/** Hosts that are never a gym. */
const RESERVED = new Set(['admin', 'www', 'api', 'app', 'platform']);

/**
 * The subdomain a gym is served from. Demo ids drop their hyphen (`iron-peak` → `ironpeak`);
 * a database gym's id is already its slug.
 */
export const subdomainFor = (id: GymId) => (demoGym(id) ? id.replace(/-/g, '') : id);

const isGymId = (v: string | null | undefined): v is GymId => !!v && (GYM_IDS as string[]).includes(v);

/**
 * Which demo gym this tab belongs to. Order: subdomain (`pulse.localhost`), then a public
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

/**
 * - `account`: one shared address; who signs in decides the gym (login-based tenancy).
 * - `gym`: the gym is known from the address (subdomain, `/join/<slug>`, `?gym=`).
 * - `receipt`: a public receipt link; its gym comes from the receipt itself.
 * - `platform`: the platform admin.
 */
export type Tenant = { kind: 'platform' } | { kind: 'gym'; gymId: GymId } | { kind: 'account' } | { kind: 'receipt'; token: string };

/**
 * How gyms are told apart in a deploy (VITE_TENANCY):
 * - `login` — everyone uses one address and signs in; the app opens the gym(s) they belong to.
 * - `subdomain` (default) — each gym has its own address, e.g. ironpeak.example.com.
 */
export const tenancyMode = (): 'login' | 'subdomain' => (import.meta.env.VITE_TENANCY === 'login' ? 'login' : 'subdomain');
export const usesSubdomains = () => tenancyMode() === 'subdomain';

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/**
 * Database-backed tenancy. `?platform` (or `admin.<domain>`) is the platform area and `/join/<slug>`
 * a gym's public lead form, in either mode. Login mode: public receipt links (`/r/<token>`) find their
 * gym from the receipt, and everything else is the shared sign-in. Subdomain mode: the subdomain, then
 * `?gym=`, then VITE_GYM_ID name the gym. Unknown or suspended gyms get a "not available" screen.
 */
export function resolveTenant(input: { hostname: string; search: string; pathname?: string; envGymId?: string; mode?: 'login' | 'subdomain' }): Tenant {
  const mode = input.mode ?? 'subdomain';
  const params = new URLSearchParams(input.search);
  const labels = input.hostname.toLowerCase().split('.');
  const sub = mode === 'subdomain' && labels.length > 1 ? labels[0] : null;
  if (sub === 'admin' || params.has('platform')) return { kind: 'platform' };

  const joinSlug = input.pathname?.match(/^\/join\/([^/?#]+)/)?.[1]?.toLowerCase();
  if (mode === 'login') {
    if (joinSlug && SLUG.test(joinSlug)) return { kind: 'gym', gymId: joinSlug };
    const token = input.pathname?.match(/^\/r\/([0-9a-f-]{36})\/?$/i)?.[1];
    if (token) return { kind: 'receipt', token };
    return { kind: 'account' };
  }

  if (sub && !RESERVED.has(sub) && SLUG.test(sub) && !/^\d+$/.test(sub)) return { kind: 'gym', gymId: sub };
  if (joinSlug && SLUG.test(joinSlug)) return { kind: 'gym', gymId: joinSlug };

  const param = params.get('gym')?.toLowerCase();
  if (param && SLUG.test(param)) return { kind: 'gym', gymId: param };

  const env = input.envGymId?.toLowerCase();
  if (env && SLUG.test(env)) return { kind: 'gym', gymId: demoGym(env) ? subdomainFor(env) : env };
  return { kind: 'gym', gymId: DEFAULT_SLUG };
}

/** The domain gyms live under: VITE_ROOT_DOMAIN, else this host without its gym/admin label. */
export function rootDomain(loc: { hostname: string; port: string; host?: string } = window.location): string {
  if (!usesSubdomains()) return loc.host ?? loc.hostname;
  const fromEnv = import.meta.env.VITE_ROOT_DOMAIN;
  if (fromEnv) return fromEnv;
  const labels = loc.hostname.split('.');
  const host = labels.length > 1 && !/^\d+$/.test(labels[labels.length - 1]) ? labels.slice(1).join('.') : loc.hostname;
  return loc.port ? `${host}:${loc.port}` : host;
}

/** How a gym's address reads in the platform: `ironpeak.gymadmin.in`, or its lead-form link on a shared address. */
export const gymAddress = (slug: string) => (usesSubdomains() ? `${slug}.${rootDomain()}` : `${rootDomain()}/join/${slug}`);

/**
 * A gym's dashboard URL: https://ironpeak.gymadmin.in, or on a shared address the sign-in with the
 * gym preselected (https://host/?open=ironpeak). Paths such as /set-password stay on the shared host.
 */
export function gymUrl(slug: string, path = '/'): string {
  if (!usesSubdomains()) return path === '/' ? `${window.location.origin}/?open=${encodeURIComponent(slug)}` : `${window.location.origin}${path}`;
  const root = rootDomain();
  return `${window.location.protocol}//${slug}.${root}${path}`;
}
