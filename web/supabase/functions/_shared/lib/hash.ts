// GENERATED from web/src/shared/lib/hash.ts by `npm run functions:sync`. Do not edit here.
/** Mirrors mobile `src/lib/hash.ts` — keep behaviour identical. */
/** FNV-1a string hash — stable colours/seeds from names. */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
