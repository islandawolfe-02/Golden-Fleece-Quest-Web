// Step-5 review fixes (pre-fix commit of step 6): busy never sticks, accepted moves stay accepted, keys are reused
// only when the result is unknown, a double click sends one move, an unguarded move is never sent.
import { act, renderHook, waitFor } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { asApiRequestError } from '../../src/api/errors';
import { sessionKey } from '../../src/api/queryKeys';
import { getSession } from '../../src/api/sessionApi';
import type { SessionSnapshot } from '../../src/api/types';
import { useMove } from '../../src/game/useMove';
import { createFakeApi, type FakeApi } from '../support/fakeApi';
import { NO_BUSY, SESSION_ID, createSeededClient, wrapperFor } from '../support/hookHarness';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const MOVE_OK = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const REPLAYED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"', 'Idempotent-Replayed': 'true' } };
const SESSION_LIVE = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"7"' } };
const errorAnswer = (status: number, code: string): { status: number; body: string } => ({
  status,
  body: JSON.stringify({ code, message: 'text', requestId: 'req-1' }),
});

function useFake(answers: Parameters<typeof createFakeApi>[0]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  return fake;
}

function headerOf(fake: FakeApi, index: number, name: string): string {
  return (fake.requests[index]?.init.headers as Record<string, string>)[name] ?? '';
}

function cached(client: QueryClient): SessionSnapshot | undefined {
  return client.getQueryData<SessionSnapshot>(sessionKey(SESSION_ID));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('busy never sticks', () => {
  test('busy ends even when the refetch after a 412 fails', async () => {
    useFake([errorAnswer(412, 'STALE_VERSION'), 'network-failure']);
    const busy = { begin: vi.fn(), end: vi.fn() };
    const { result } = renderHook(() => useMove(SESSION_ID, busy), { wrapper: wrapperFor(createSeededClient()) });

    busy.end.mockClear(); // ignore the call made when the hook mounts
    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.error?.code).toBe('STALE_VERSION'));

    await waitFor(() => expect(busy.end).toHaveBeenCalled());
  });
});

describe('an accepted move stays accepted', () => {
  test('a replayed move whose refetch fails is a success with a refresh notice and no ETag', async () => {
    useFake([REPLAYED, 'network-failure']);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.refreshFailed).toBe(true));

    expect(result.current.error).toBeNull();
    expect(cached(client)?.session.state.position).toEqual({ x: 1, y: 0 });
    expect(cached(client)?.etag).toBeNull();
  });

  test('the replayed body is never rendered: only the live snapshot is written', async () => {
    useFake([REPLAYED, SESSION_LIVE]);
    const client = createSeededClient();
    const written: (string | null)[] = [];
    client.getQueryCache().subscribe((event) => {
      const data = event.query.state.data as SessionSnapshot | undefined;
      if (data !== undefined) {
        written.push(data.etag);
      }
    });
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(cached(client)?.etag).toBe('"7"'));

    expect(written).not.toContain('"2"');
  });
});

describe('keys and ETags on Try again', () => {
  test('after a 412 Try again sends nothing and the next move gets a new key', async () => {
    const fake = useFake([errorAnswer(412, 'STALE_VERSION'), SESSION_LIVE, MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(2));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.tryAgain());
    expect(fake.requests).toHaveLength(2);
    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(3));

    expect(headerOf(fake, 2, 'Idempotency-Key')).not.toBe(headerOf(fake, 0, 'Idempotency-Key'));
    expect(headerOf(fake, 2, 'If-Match')).toBe('"7"');
  });

  test('Try again after a network failure re-sends the ETag of the first attempt', async () => {
    const fake = useFake(['network-failure', MOVE_OK]);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.error?.code).toBe('NETWORK_ERROR'));
    client.setQueryData(sessionKey(SESSION_ID), { ...cached(client), etag: '"9"' });
    act(() => result.current.tryAgain());
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(headerOf(fake, 1, 'If-Match')).toBe('"1"');
    expect(headerOf(fake, 1, 'Idempotency-Key')).toBe(headerOf(fake, 0, 'Idempotency-Key'));
  });
});

describe('one move at a time and never unguarded', () => {
  test('a double click sends one move', async () => {
    const fake = useFake([MOVE_OK, MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => {
      result.current.move('east', false);
      result.current.move('east', false);
    });
    await waitFor(() => expect(fake.requests).toHaveLength(1)); // the answer needs a real handshake first
    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(fake.requests).toHaveLength(1);
  });

  test('with no cached ETag the session is read first and its ETag guards the move', async () => {
    const fake = useFake([SESSION_LIVE, MOVE_OK]);
    const client = createSeededClient();
    client.setQueryData(sessionKey(SESSION_ID), { ...cached(client), etag: null });
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(fake.requests.map((request) => request.init.method)).toEqual(['GET', 'POST']);
    expect(headerOf(fake, 1, 'If-Match')).toBe('"7"');
  });
});

describe('cancelled requests', () => {
  test('a cancelled request is not shown as an error', () => {
    const cancelled = Object.assign(new Error('aborted'), { name: 'AbortError' });

    expect(asApiRequestError(cancelled)).toBeNull();
  });

  test('getSession passes the abort signal to fetch', async () => {
    const fake = createFakeApi([{ status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);
    const controller = new AbortController();

    await getSession(SESSION_ID, fake.fetch, controller.signal);

    expect(fake.requests[0]?.init.signal).toBe(controller.signal);
  });
});
