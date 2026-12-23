/**
 * Demo-only persistence so a public page opened in another tab (lead form) can reach the
 * admin tab's in-memory data. Real deployments replace this with the backend.
 * Every read and write is guarded: storage can be unavailable.
 */
const prefix = 'gym-admin:demo-data:';

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(prefix + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(prefix + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: data stays in this tab only */
  }
}

const CHANNEL = 'gym-admin-demo';

export function broadcast(message: { type: string; gymId: string }) {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.postMessage(message);
    c.close();
  } catch {
    /* BroadcastChannel unavailable */
  }
}

export function subscribe(handler: (message: { type: string; gymId: string }) => void): () => void {
  try {
    const c = new BroadcastChannel(CHANNEL);
    c.onmessage = (e) => handler(e.data);
    return () => c.close();
  } catch {
    return () => {};
  }
}

/** Unit tests run without a DOM. */
export const hasWindow = typeof window !== 'undefined';
