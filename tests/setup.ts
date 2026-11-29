import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
// Without this, every render stays in the page and later tests see old screens.
afterEach(() => {
  cleanup();
  localStorage.clear(); // saved ids and logs must never leak from one test into the next
});

// jsdom has no canvas, and any test that wins a game would start the real confetti animation and fail later with an
// uncaught error. Every test file gets a library that draws nothing; tests that count bursts replace this again.
vi.mock('canvas-confetti', () => ({ default: { create: () => Object.assign((): null => null, { reset: (): void => undefined }) } }));
