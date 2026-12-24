/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GYM_ID?: string;
  readonly VITE_DEMO?: string;
  /** `mock` (default): in-browser demo data. `supabase`: the database at VITE_SUPABASE_URL. */
  readonly VITE_DATA_SOURCE?: 'mock' | 'supabase';
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Domain gyms are served under (`ironpeak.<root>`, `admin.<root>`). Defaults to the current host's parent. */
  readonly VITE_ROOT_DOMAIN?: string;
  /** `login`: one shared address; who signs in decides the gym. `subdomain` (default): one address per gym. */
  readonly VITE_TENANCY?: 'login' | 'subdomain';
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
