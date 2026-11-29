// Step 9: the themed sentence for each error (plan 3.4), the wait rule for 429 and 503, and the compass lock.
// Expected sentences are literals from the plan table.
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import {
  DEFAULT_RETRY_WAIT_SECONDS,
  MAXIMUM_RETRY_WAIT_SECONDS,
  describeError,
  isAppBug,
  retryWaitSeconds,
} from '../../src/copy/messages';
import { useRetryWait } from '../../src/game/useRetryWait';

function failure(status: number, code: string, retryAfter: number | null = null): ApiRequestError {
  return new ApiRequestError(status, code, 'server text', 'req-1', retryAfter);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('describeError gives the themed sentence of each row of plan 3.4', () => {
  test.each([
    [failure(409, 'ILLEGAL_ACTION'), 'That way is blocked.'],
    [failure(409, 'GAME_COMPLETE'), 'This voyage is over. Sail again.'],
    [failure(412, 'STALE_VERSION'), 'This voyage changed in another tab. Reload it to continue.'],
    [failure(422, 'IDEMPOTENCY_KEY_REUSED'), 'Something went wrong in the app. Please sail again.'],
    [failure(400, 'INVALID_REQUEST'), 'Something went wrong in the app. Please sail again.'],
    [failure(413, 'PAYLOAD_TOO_LARGE'), 'Something went wrong in the app. Please sail again.'],
    [failure(404, 'NOT_FOUND'), 'No voyage with that id.'],
    [failure(500, 'SAVE_FAILED'), 'The voyage could not be saved. Your position is unchanged.'],
    [failure(500, 'INTERNAL_ERROR'), 'The harbour is in trouble. Nothing was changed.'],
    [failure(503, 'HINT_UNAVAILABLE'), 'The seer cannot be reached. Your voyage is unaffected.'],
    [failure(0, 'NETWORK_ERROR'), 'No answer from the harbour. Not sure the move was saved.'],
    [failure(418, 'HTTP_ERROR'), 'Unexpected reply (HTTP 418).'],
    [failure(502, 'BAD_GATEWAY'), 'Unexpected reply (HTTP 502).'],
  ])('%#: %s', (error, sentence) => {
    expect(describeError(error)).toBe(sentence);
  });

  test('429 and 503 STORE_UNAVAILABLE say how long to wait, from Retry-After', () => {
    expect(describeError(failure(429, 'TOO_MANY_REQUESTS', 5))).toBe('The seas are busy. Try again in 5 seconds.');
    expect(describeError(failure(503, 'STORE_UNAVAILABLE', 10))).toBe(
      'The harbour records are unavailable. Try again in 10 seconds.',
    );
  });

  test('one second is not plural', () => {
    expect(describeError(failure(429, 'TOO_MANY_REQUESTS', 1))).toBe('The seas are busy. Try again in 1 second.');
  });
});

describe('retryWaitSeconds', () => {
  test('a missing Retry-After gives the default of 2 seconds', () => {
    expect(DEFAULT_RETRY_WAIT_SECONDS).toBe(2);
    expect(retryWaitSeconds(failure(429, 'TOO_MANY_REQUESTS'))).toBe(2);
  });

  test('a Retry-After above the cap is cut to 30 seconds', () => {
    expect(MAXIMUM_RETRY_WAIT_SECONDS).toBe(30);
    expect(retryWaitSeconds(failure(503, 'STORE_UNAVAILABLE', 99))).toBe(30);
  });

  test('a Retry-After of 7 is used as sent', () => {
    expect(retryWaitSeconds(failure(429, 'TOO_MANY_REQUESTS', 7))).toBe(7);
  });

  test('other errors and no error give no wait', () => {
    expect(retryWaitSeconds(failure(500, 'SAVE_FAILED'))).toBeNull();
    expect(retryWaitSeconds(failure(503, 'HINT_UNAVAILABLE'))).toBeNull();
    expect(retryWaitSeconds(null)).toBeNull();
  });
});

describe('isAppBug', () => {
  test('422, 400 and 413 codes are our own bugs; others are not', () => {
    expect(isAppBug(failure(422, 'IDEMPOTENCY_KEY_REUSED'))).toBe(true);
    expect(isAppBug(failure(400, 'INVALID_REQUEST'))).toBe(true);
    expect(isAppBug(failure(413, 'PAYLOAD_TOO_LARGE'))).toBe(true);
    expect(isAppBug(failure(409, 'ILLEGAL_ACTION'))).toBe(false);
  });
});

describe('useRetryWait locks the controls for the wait and then lets go (fake timers)', () => {
  test('429 with Retry-After 5 is waiting for 5 seconds, then not', () => {
    vi.useFakeTimers();
    const error = failure(429, 'TOO_MANY_REQUESTS', 5);
    const { result } = renderHook(() => useRetryWait(error));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(4999));
    expect(result.current).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(false);
  });

  test('a new 429 waits again after the first wait ended', () => {
    vi.useFakeTimers();
    const first = failure(429, 'TOO_MANY_REQUESTS', 2);
    const { result, rerender } = renderHook(({ error }) => useRetryWait(error), { initialProps: { error: first } });
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current).toBe(false);

    rerender({ error: failure(429, 'TOO_MANY_REQUESTS', 2) });

    expect(result.current).toBe(true);
  });

  test('an error with no wait never locks, and no error never locks', () => {
    const { result } = renderHook(() => useRetryWait(failure(500, 'SAVE_FAILED')));
    expect(result.current).toBe(false);
    const none = renderHook(() => useRetryWait(null));
    expect(none.result.current).toBe(false);
  });
});
