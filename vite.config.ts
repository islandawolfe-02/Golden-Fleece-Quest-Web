import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

// Where the dev server forwards /api. Default: the services repo's own game-api port (run-local.sh).
const DEFAULT_API_TARGET = 'http://127.0.0.1:5055';
// Bound to the loopback address only (owner network rule for the work laptop): never 0.0.0.0, never host: true.
const DEV_SERVER_HOST = '127.0.0.1';

// One config for the dev server, the build and the tests.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  server: {
    host: DEV_SERVER_HOST,
    // The page and the API share one origin, as behind the NGINX edge: the checker fetches /api/... from the page.
    proxy: { '/api': loadEnv(mode, '.', 'API_PROXY').API_PROXY_TARGET ?? DEFAULT_API_TARGET },
  },
  preview: { host: DEV_SERVER_HOST },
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
}));
