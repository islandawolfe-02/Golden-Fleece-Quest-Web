import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// One config for the dev server, the build and the tests.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Why threads: on the slow /mnt/c disk in WSL one run once hit vitest's fixed 60 s worker start limit
    // (not configurable in vitest 5), and a slow run took 65 s. Threads skip spawning a new node process per
    // worker. It is a mitigation, not a cure: one later run still failed after 60 s (evidence/step-02-green-gate.txt) and
    // 10 more did not. The real cure is a Linux disk (CI, or the repo inside WSL).
    pool: 'threads',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/component/**/*.test.{ts,tsx}'],
  },
});
