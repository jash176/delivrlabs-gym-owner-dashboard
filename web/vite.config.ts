import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5180,
    // Subdomain routing: ironpeak.localhost, zenflow.localhost, pulse.localhost.
    allowedHosts: ['.localhost'],
  },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
