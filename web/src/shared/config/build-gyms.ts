/** Mirrors mobile `src/config/build-gyms.ts` — keep behaviour identical. Web uses it for the pre-config splash and favicon. */
/**
 * Build-time identity for each white-label gym. Imported by `app.config.ts`
 * (Node), so keep this file self-contained: no `@/` imports, no React Native.
 */
export type BuildGym = {
  id: 'iron-peak' | 'zen-flow' | 'pulse';
  name: string;
  slug: string;
  scheme: string;
  bundleId: string;
  /** Splash / adaptive icon background. */
  brandColor: string;
  /** Foreground colour of the monogram on `brandColor`. */
  onBrandColor: string;
  monogram: string;
};

export const BUILD_GYMS: Record<BuildGym['id'], BuildGym> = {
  'iron-peak': {
    id: 'iron-peak',
    name: 'Iron Peak',
    slug: 'iron-peak-fitness',
    scheme: 'ironpeak',
    bundleId: 'fit.ironpeak.app',
    brandColor: '#141414',
    onBrandColor: '#FF5A1F',
    monogram: 'IP',
  },
  'zen-flow': {
    id: 'zen-flow',
    name: 'Zen Flow',
    slug: 'zen-flow-studio',
    scheme: 'zenflow',
    bundleId: 'studio.zenflow.app',
    brandColor: '#6B8F71',
    onBrandColor: '#F6F1E9',
    monogram: 'ZF',
  },
  pulse: {
    id: 'pulse',
    name: 'Pulse',
    slug: 'pulse-athletics',
    scheme: 'pulseathletics',
    bundleId: 'in.pulseathletics.app',
    brandColor: '#E6FF00',
    onBrandColor: '#0B0B0F',
    monogram: 'P',
  },
};

export const DEFAULT_GYM_ID: BuildGym['id'] = 'iron-peak';

export function getBuildGym(id: string | undefined): BuildGym {
  return BUILD_GYMS[(id ?? DEFAULT_GYM_ID) as BuildGym['id']] ?? BUILD_GYMS[DEFAULT_GYM_ID];
}
