/** Demo controls (and their persisted overrides) exist only in dev or with VITE_DEMO=1. */
export const DEMO_ENABLED = import.meta.env.DEV || import.meta.env.VITE_DEMO === '1';
