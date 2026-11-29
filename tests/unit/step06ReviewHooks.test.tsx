// Parent review of step 6, hook level (pre-fix of step 7): busy ends from the right event, a move that was not sent
// changes nothing, a refresh notice clears, and a second open call is ignored while one is running.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor, type RenderHookResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { useBusy } from '../../src/game/useBusy';
import { createQueryClient } from '../../src/game/queryClient';
import { useMove, type MoveHook } from '../../src/game/useMove';
import { useOpenSession } from '../../src/game/useOpenSession';
import { createFakeApi, type FakeApi } from '../support/fakeApi';
import { NO_BUSY, createSeededClient, wrapperFor, SESSION_ID } from '../support/hookHarness';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const REPLAYED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"', 'Idempotent-Replayed': 'true' } };
const SESSION_LIVE = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"7"' } };
const ILLEGAL = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-1' }),
};
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };

function stubFetch(answers: Parameters<typeof createFakeApi>[0]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('busy for a move ends only when the move settles', () => {
  test('a newer snapshot time (the refetch before the send) does not end busy for a move', () => {
    const { result, rerender } = renderHook(({ updatedAt }) => useBusy(updatedAt), { initialProps: { updatedAt: 100 } });

    act(() => result.current.begin());
    rerender({ updatedAt: 200 });

    expect(result.current.isBusy).toBe(true);
  });

  test('an open ends busy when its own snapshot is rendered (New game and Load session)', () => {
    const { result, rerender } = renderHook(({ updatedAt }) => useBusy(updatedAt), { initialProps: { updatedAt: 100 } });

    act(() => result.current.beginOpen());
    rerender({ updatedAt: 100 });
    expect(result.current.isBusy).toBe(true);
    act(() => result.current.endOpenAt(200));
    rerender({ updatedAt: 200 });

    expect(result.current.isBusy).toBe(false);
  });
});

describe('a move that was not sent changes nothing', () => {
  test('move returns true when sent and false while another move is in flight', async () => {
    stubFetch([{ status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } }]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });
    let first = false;
    let second = true;

    act(() => {
      first = result.current.move('east', false);
      second = result.current.move('east', false);
    });

    expect(first).toBe(true);
    expect(second).toBe(false);
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });
});

describe('the refresh notice clears', () => {
  async function moveWithFailedRefresh(): Promise<RenderHookResult<MoveHook, unknown>> {
    stubFetch([REPLAYED, 'network-failure', SESSION_LIVE, ILLEGAL]);
    const rendered = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });
    act(() => {
      rendered.result.current.move('east', false);
    });
    await waitFor(() => expect(rendered.result.current.refreshFailed).toBe(true));
    return rendered;
  }

  test('refreshFailed clears at once when a new move is sent', async () => {
    const { result } = await moveWithFailedRefresh();

    act(() => {
      result.current.move('south', false);
    });

    expect(result.current.refreshFailed).toBe(false);
    await waitFor(() => expect(result.current.isPending).toBe(false));
  });

  test('clearRefreshFailed clears it (called by New game and Load session)', async () => {
    const { result } = await moveWithFailedRefresh();

    act(() => result.current.clearRefreshFailed());

    expect(result.current.refreshFailed).toBe(false);
  });
});

describe('open ignores a second call while one is running', () => {
  test('two New game calls in one tick send one request', async () => {
    const fake = stubFetch([START, START]);
    const beginOpen = vi.fn();
    const busy = { beginOpen, endOpenAt: vi.fn(), end: vi.fn() };
    const onOpened = vi.fn();
    const client = createQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useOpenSession('reference', busy, onOpened), { wrapper });

    act(() => {
      result.current.newGame();
      result.current.newGame();
    });

    await waitFor(() => expect(onOpened).toHaveBeenCalledTimes(1));
    expect(fake.requests).toHaveLength(1);
    expect(beginOpen).toHaveBeenCalledTimes(1);
  });
});
