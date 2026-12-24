import { fileURLToPath, URL } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Integration tests against a running Supabase (local by default: `supabase start`,
 * `supabase functions serve`, `npm run db:seed`). Run with `npm run test:integration`.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: { environment: 'node', include: ['src/**/*.integration.test.ts'], testTimeout: 60_000, hookTimeout: 60_000, fileParallelism: false },
});
