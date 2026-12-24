/**
 * Where data comes from. `mock` keeps today's seeded in-browser demo; `supabase` reads and writes
 * the database. Chosen once per build by VITE_DATA_SOURCE (default `mock`).
 */
export type DataSource = 'mock' | 'supabase';

const env = (typeof import.meta !== 'undefined' && import.meta.env) || ({} as ImportMetaEnv);

let current: DataSource = env.VITE_DATA_SOURCE === 'supabase' ? 'supabase' : 'mock';

export const getDataSource = (): DataSource => current;
export const isSupabase = () => current === 'supabase';

/** Tests only. */
export function setDataSourceForTests(s: DataSource) {
  current = s;
}
