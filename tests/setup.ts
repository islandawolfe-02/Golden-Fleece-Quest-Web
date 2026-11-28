import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest globals are off, so Testing Library cannot register its own cleanup.
// Without this, every render stays in the page and later tests see old screens.
afterEach(() => {
  cleanup();
});
