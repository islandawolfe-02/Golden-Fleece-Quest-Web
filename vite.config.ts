import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// One config for the dev server, the build and the tests.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Why threads: on the slow /mnt/c disk in WSL one run once hit vitest's fixed 60 s worker start limit
    // (not configurable in vitest 5), and a slow run took 65 s. Threads skip spawning a new node process per
    // worker. We could not reproduce the failure (evidence/step-02-p2-*), so this is a mitigation, not a proven cure.
    pool: 'threads',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/component/**/*.test.{ts,tsx}'],
  },
});
