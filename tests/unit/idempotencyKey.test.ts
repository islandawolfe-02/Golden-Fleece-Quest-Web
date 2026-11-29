import { afterEach, expect, test, vi } from 'vitest';
import { newIdempotencyKey } from '../../src/game/idempotencyKey';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the key falls back to random bytes when crypto.randomUUID is not available', () => {
  // Arrange: a page served over plain http has no randomUUID, only getRandomValues.
  vi.stubGlobal('crypto', { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });

  // Act
  const first = newIdempotencyKey();
  const second = newIdempotencyKey();

  // Assert: 32 hex digits fit the backend rule ^[A-Za-z0-9._-]{1,64}$ and two keys differ.
  expect(first).toMatch(/^[0-9a-f]{32}$/);
  expect(second).not.toBe(first);
});

test('the key is a UUID when crypto.randomUUID is available', () => {
  const key = newIdempotencyKey();

  expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});
