/** Mirrors mobile `src/services/network.ts` — keep behaviour identical. */
/** Simulated network conditions, driven by the demo panel. */

let slow = false;

export function setSlowNetwork(value: boolean) {
  slow = value;
}

export function latency(ms: number): Promise<void> {
  const total = slow ? ms * 4 + 1200 : ms;
  return new Promise((resolve) => setTimeout(resolve, total));
}
