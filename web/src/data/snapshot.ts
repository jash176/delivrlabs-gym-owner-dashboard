/**
 * The per-gym snapshot cache for the Supabase source. Services `await ready(gymId)` first; after
 * that, the synchronous `getDb` / `getStore` they already use return the loaded snapshot.
 *
 * Concurrent readers share one load. `useWrite` marks the snapshot stale after every write (before
 * it invalidates the gym's React Query keys), so the refetching pages all wait on a single reload.
 * Kept outside React Query on purpose: a refetch there can cancel a load other pages are awaiting.
 */
import { setDbProvider } from '@shared/services/mock/db';
import { setSimulatedLatency } from '@shared/services/network';

import type { WebStore } from '@/services/store';

import { isSupabase } from './source';
import { loadSnapshot } from './supabase-source';

/** Reads within this window reuse the snapshot; writes in this tab expire it immediately. */
const FRESH_MS = 30_000;

type Entry = { promise: Promise<WebStore>; at: number; stale: boolean };
const entries = new Map<string, Entry>();
const loaded = new Map<string, WebStore>();

export const loadedStore = (gymId: string) => loaded.get(gymId);

if (isSupabase()) {
  setDbProvider((gymId) => loaded.get(gymId)?.db);
  setSimulatedLatency(false);
}

/** Make sure this gym's snapshot is loaded (and fresh). No-op for the mock source. */
export async function ready(gymId: string): Promise<void> {
  if (!isSupabase()) return;
  let e = entries.get(gymId);
  if (!e || e.stale || Date.now() - e.at > FRESH_MS) {
    const promise = loadSnapshot(gymId);
    const entry: Entry = { promise, at: Date.now(), stale: false };
    entries.set(gymId, entry);
    // A failed load isn't cached: the next read tries again.
    promise.catch(() => {
      if (entries.get(gymId) === entry) entries.delete(gymId);
    });
    e = entry;
  }
  const s = await e.promise;
  // Only the newest load wins (an older one finishing late must not overwrite it).
  if (entries.get(gymId) === e) loaded.set(gymId, s);
  else if (!loaded.has(gymId)) loaded.set(gymId, s);
}

/** The next `ready(gymId)` reloads from the database. */
export function markSnapshotStale(gymId: string) {
  const e = entries.get(gymId);
  if (e) e.stale = true;
}

/** Reload now and wait (writes that must return fresh derived data). */
export async function reloadSnapshot(gymId: string) {
  markSnapshotStale(gymId);
  await ready(gymId);
}
