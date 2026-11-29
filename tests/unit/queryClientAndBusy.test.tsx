import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import { createQueryClient, shouldRetryQuery } from '../../src/game/queryClient';
import { useBusy } from '../../src/game/useBusy';

const networkError = new ApiRequestError(0, 'NETWORK_ERROR', 'x', null, null);
const notFound = new ApiRequestError(404, 'NOT_FOUND', 'x', 'r', null);
const unavailable = new ApiRequestError(503, 'STORE_UNAVAILABLE', 'x', 'r', 2);

describe('QueryClient defaults (plan 3.2)', () => {
  test('queries never refetch by themselves and mutations never retry', () => {
    const defaults = createQueryClient().getDefaultOptions();

    expect(defaults.queries?.staleTime).toBe(Infinity);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
    expect(defaults.queries?.retryDelay).toBe(1000);
    expect(defaults.mutations?.retry).toBe(false);
  });

  test('a query is retried once, and only for a network failure or a 503', () => {
    expect(shouldRetryQuery(0, networkError)).toBe(true);
    expect(shouldRetryQuery(0, unavailable)).toBe(true);
    expect(shouldRetryQuery(0, notFound)).toBe(false);
    expect(shouldRetryQuery(1, networkError)).toBe(false);
  });
});

describe('useBusy', () => {
  test('busy is true as soon as beginOpen is called and stays until the open snapshot is rendered', () => {
    const { result, rerender } = renderHook(({ updatedAt }) => useBusy(updatedAt), { initialProps: { updatedAt: 100 } });
    expect(result.current.isBusy).toBe(false);

    act(() => result.current.beginOpen());
    expect(result.current.isBusy).toBe(true);
    rerender({ updatedAt: 100 });
    expect(result.current.isBusy).toBe(true);
    act(() => result.current.endOpenAt(200));
    rerender({ updatedAt: 200 });

    expect(result.current.isBusy).toBe(false);
  });

  test('end clears busy when no new snapshot comes (a failed move)', () => {
    const { result } = renderHook(() => useBusy(100));

    act(() => result.current.begin());
    act(() => result.current.end());

    expect(result.current.isBusy).toBe(false);
  });
});
