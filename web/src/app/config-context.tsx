import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { ColorMode, GymConfig, GymId, Plan } from '@shared/config/gym-config.types';
import type { FeatureOverrides } from '@shared/features/resolve-features';
import { fetchGymConfig, getOfflineConfig } from '@shared/services/config-service';
import { setSlowNetwork } from '@shared/services/network';

import { fetchGymConfigFromDb } from '@/data/gym-config-source';
import { isSupabase } from '@/data/source';
import { useAsync } from '@/hooks/use-async';

import { DEMO_ENABLED } from './demo-flag';
import { resolveGymId, resolveTenant, tenancyMode, type Tenant } from './resolve-gym';

/**
 * Session switches. In production only `gymId` is set (from the URL); the rest
 * are layered on by the demo panel. There is no role here: the web app is owner-only.
 */
export type DemoState = {
  gymId: GymId;
  /** null = the plan the backend sent. */
  plan: Plan | null;
  /** Layered over the backend's featureOverrides. */
  overrides: FeatureOverrides;
  mode: ColorMode | null;
  forceConfigError: boolean;
  slowNetwork: boolean;
};

export type ConfigContextValue = {
  status: 'loading' | 'error' | 'ready';
  /** Effective config (backend config + demo layers). Always present so boot screens can theme themselves. */
  config: GymConfig;
  /** The config exactly as the backend sent it, before demo layers. */
  baseConfig: GymConfig;
  /** Set when running on a cached or fallback config after a failed fetch. */
  offline: 'cache' | 'fallback' | null;
  error: Error | undefined;
  retry: () => void;
  continueOffline: () => void;
  demo: DemoState;
  setDemo: (patch: Partial<DemoState>) => void;
};

const ConfigContext = createContext<ConfigContextValue | null>(null);

function applyDemo(base: GymConfig, demo: DemoState): GymConfig {
  return {
    ...base,
    plan: demo.plan ?? base.plan,
    mode: demo.mode ?? base.mode,
    featureOverrides: { ...base.featureOverrides, ...demo.overrides },
  };
}

/** Which gym this tab is for: a demo id (mock data) or a slug from the URL (database). */
export function currentTenant(): Tenant {
  const input = {
    hostname: window.location.hostname,
    search: window.location.search,
    pathname: window.location.pathname,
    envGymId: import.meta.env.VITE_GYM_ID,
    mode: tenancyMode(),
  };
  if (!isSupabase()) return { kind: 'gym', gymId: resolveGymId(input) };
  const t = resolveTenant(input);
  // `?platform` on a shared host only appears on the first URL: remember it for the tab so in-app
  // links and reloads stay in the platform area (until the user switches back to a gym).
  try {
    // "Open dashboard" from the platform (`?open=<gym>`) leaves the platform area for this tab.
    if (new URLSearchParams(input.search).has('open')) window.sessionStorage.removeItem(PLATFORM_TAB);
    if (t.kind === 'platform') window.sessionStorage.setItem(PLATFORM_TAB, '1');
    else if ((t.kind === 'account' || (t.kind === 'gym' && input.mode === 'subdomain' && !input.hostname.includes('.') && !/^\/join\//.test(input.pathname) && !new URLSearchParams(input.search).has('gym'))) && window.sessionStorage.getItem(PLATFORM_TAB))
      return { kind: 'platform' };
  } catch {
    /* storage unavailable */
  }
  return t;
}

/** Leave the platform area in this tab (back to the gym sign-in / gym picker). */
export function leavePlatform() {
  try {
    window.sessionStorage.removeItem(PLATFORM_TAB);
  } catch {
    /* storage unavailable */
  }
}

const PLATFORM_TAB = 'gym-admin:platform-tab';

const initialGymId = (fixed?: GymId): GymId => {
  if (fixed) return fixed;
  const t = currentTenant();
  return t.kind === 'gym' ? t.gymId : '';
};

const loadConfig = (gymId: GymId, forceError: boolean) =>
  isSupabase() && !forceError ? fetchGymConfigFromDb(gymId) : fetchGymConfig(gymId, { forceError });

/**
 * Demo layers survive a reload in this tab (so typing a URL keeps your overrides).
 * Keyed by gym; the config error switch is never restored. Storage may be unavailable.
 */
type StoredDemo = Pick<DemoState, 'plan' | 'overrides' | 'mode' | 'slowNetwork'>;
const demoKey = (gymId: GymId) => `gym-admin:demo:${gymId}`;

function readDemo(gymId: GymId): Partial<StoredDemo> {
  if (!DEMO_ENABLED) return {};
  try {
    const raw = window.sessionStorage.getItem(demoKey(gymId));
    return raw ? (JSON.parse(raw) as Partial<StoredDemo>) : {};
  } catch {
    return {};
  }
}

function writeDemo(gymId: GymId, d: StoredDemo) {
  if (!DEMO_ENABLED) return;
  try {
    window.sessionStorage.setItem(demoKey(gymId), JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

/** `gymId` fixes the gym (login-based tenancy); otherwise it comes from the address. */
export function ConfigProvider({ gymId: fixedGymId, children }: { gymId?: GymId; children: ReactNode }) {
  const [demo, setDemoState] = useState<DemoState>(() => {
    const gymId = initialGymId(fixedGymId);
    const stored = readDemo(gymId);
    const slowNetwork = stored.slowNetwork ?? false;
    // Before the first fetch, so the very first config request honours it.
    setSlowNetwork(slowNetwork);
    return {
      gymId,
      plan: stored.plan ?? null,
      overrides: stored.overrides ?? {},
      mode: stored.mode ?? null,
      forceConfigError: false,
      slowNetwork,
    };
  });
  const [offlineFor, setOfflineFor] = useState<string | null>(null);

  useEffect(() => {
    setSlowNetwork(demo.slowNetwork);
  }, [demo.slowNetwork]);

  useEffect(() => {
    writeDemo(demo.gymId, { plan: demo.plan, overrides: demo.overrides, mode: demo.mode, slowNetwork: demo.slowNetwork });
  }, [demo.gymId, demo.plan, demo.overrides, demo.mode, demo.slowNetwork]);

  const fetchKey = `${demo.gymId}:${demo.forceConfigError}`;
  const result = useAsync(() => loadConfig(demo.gymId, demo.forceConfigError), fetchKey);

  const goneOffline = result.status === 'error' && offlineFor === fetchKey;
  const offline = goneOffline ? getOfflineConfig(demo.gymId) : null;
  const baseConfig =
    result.status === 'success' ? result.data : (offline?.config ?? getOfflineConfig(demo.gymId).config);

  const value: ConfigContextValue = {
    status: result.status === 'success' || goneOffline ? 'ready' : result.status === 'error' ? 'error' : 'loading',
    config: applyDemo(baseConfig, demo),
    baseConfig,
    offline: offline?.source ?? null,
    error: result.error,
    retry: result.retry,
    continueOffline: () => setOfflineFor(fetchKey),
    demo,
    setDemo: (patch) => setDemoState((d) => ({ ...d, ...patch })),
  };

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfigState(): ConfigContextValue {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error('useConfigState must be used inside <ConfigProvider>');
  return ctx;
}

/** The gym config, or null outside a gym (the platform area). */
export function useMaybeGym(): GymConfig | null {
  return useContext(ConfigContext)?.config ?? null;
}

export function useGym(): GymConfig {
  return useConfigState().config;
}

export function useGymId(): GymId {
  return useConfigState().demo.gymId;
}
