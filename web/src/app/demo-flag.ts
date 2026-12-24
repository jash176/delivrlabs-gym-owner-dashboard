/** Demo controls (and their persisted overrides) exist only in dev or with VITE_DEMO=1. */
/** Never with real data (VITE_DATA_SOURCE=supabase): the panel rewrites plan and features locally. */
export const DEMO_ENABLED = (import.meta.env.DEV || import.meta.env.VITE_DEMO === '1') && import.meta.env.VITE_DATA_SOURCE !== 'supabase';
