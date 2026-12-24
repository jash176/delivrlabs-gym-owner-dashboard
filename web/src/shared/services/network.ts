/** Mirrors mobile `src/services/network.ts` — keep behaviour identical. */
/** Simulated network conditions, driven by the demo panel. */

let slow = false;
/** Off when data comes from a real backend (web: VITE_DATA_SOURCE=supabase). */
let simulated = true;

export function setSlowNetwork(value: boolean) {
  slow = value;
}

export function setSimulatedLatency(value: boolean) {
  simulated = value;
}

export function latency(ms: number): Promise<void> {
  if (!simulated) return Promise.resolve();
  const total = slow ? ms * 4 + 1200 : ms;
  return new Promise((resolve) => setTimeout(resolve, total));
}
