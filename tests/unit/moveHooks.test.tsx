import { act, renderHook, waitFor } from '@testing-library/react';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { sessionKey } from '../../src/api/queryKeys';
import type { SessionSnapshot } from '../../src/api/types';
import { useMove } from '../../src/game/useMove';
import { useSeer } from '../../src/game/useSeer';
import { useSessionSnapshot } from '../../src/game/useSessionSnapshot';
import { createFakeApi, type FakeApi } from '../support/fakeApi';
import { NO_BUSY, SESSION_ID, createSeededClient, wrapperFor } from '../support/hookHarness';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

// Expected paths, positions and ETags are literals from api-endpoints.md and the plan (sections 3.2 to 3.4).
const MOVE_OK = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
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

function cachedSnapshot(client: QueryClient): SessionSnapshot | undefined {
  return client.getQueryData<SessionSnapshot>(sessionKey(SESSION_ID));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useMove keys', () => {
  test('each click gets a different Idempotency-Key', async () => {
    const fake = useFake([MOVE_OK, MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(1)); // the first answer needs a real handshake first
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.move('south', false));
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(headerOf(fake, 0, 'Idempotency-Key')).not.toBe(headerOf(fake, 1, 'Idempotency-Key'));
    expect(headerOf(fake, 0, 'Idempotency-Key')).toHaveLength(36);
  });

  test('Try again re-sends the same key', async () => {
    const fake = useFake(['network-failure', MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.error?.code).toBe('NETWORK_ERROR'));
    act(() => result.current.tryAgain());
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(headerOf(fake, 1, 'Idempotency-Key')).toBe(headerOf(fake, 0, 'Idempotency-Key'));
  });

  test('a 422 sets a bug notice and the next click gets a new key', async () => {
    const fake = useFake([errorAnswer(422, 'IDEMPOTENCY_KEY_REUSED'), MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(result.current.bugNotice).toBe(true));
    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(2));

    expect(headerOf(fake, 1, 'Idempotency-Key')).not.toBe(headerOf(fake, 0, 'Idempotency-Key'));
    await waitFor(() => expect(result.current.bugNotice).toBe(false));
  });
});

describe('useMove cache', () => {
  test('the move response replaces the cached snapshot', async () => {
    useFake([MOVE_OK]);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));

    await waitFor(() => expect(cachedSnapshot(client)?.etag).toBe('"2"'));
    expect(cachedSnapshot(client)?.session.state.position).toEqual({ x: 1, y: 0 });
  });

  test('an ILLEGAL_ACTION leaves the cached state unchanged', async () => {
    useFake([errorAnswer(409, 'ILLEGAL_ACTION')]);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('south', false));
    await waitFor(() => expect(result.current.error?.code).toBe('ILLEGAL_ACTION'));

    expect(cachedSnapshot(client)?.session.state.position).toEqual({ x: 0, y: 0 });
    expect(cachedSnapshot(client)?.etag).toBe('"1"');
  });

  test('a 412 refetches the session and does not replay the move', async () => {
    const fake = useFake([errorAnswer(412, 'STALE_VERSION'), SESSION_LIVE]);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(cachedSnapshot(client)?.etag).toBe('"7"'));

    expect(fake.requests.map((request) => request.init.method)).toEqual(['POST', 'GET']);
  });

  test('after a replayed response the session is refetched so the next If-Match is the live ETag', async () => {
    const replayed = { ...MOVE_OK, headers: { ETag: '"2"', 'Idempotent-Replayed': 'true' } };
    const fake = useFake([replayed, SESSION_LIVE]);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(cachedSnapshot(client)?.etag).toBe('"7"'));

    expect(fake.requests.map((request) => request.init.method)).toEqual(['POST', 'GET']);
  });

  test('a move sends the cached ETag as If-Match', async () => {
    const fake = useFake([MOVE_OK]);
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(createSeededClient()) });

    act(() => result.current.move('east', false));
    await waitFor(() => expect(fake.requests).toHaveLength(1));

    expect(headerOf(fake, 0, 'If-Match')).toBe('"1"');
  });
});

describe('useSeer and useSessionSnapshot', () => {
  test('advice never changes the session cache', async () => {
    const advice = { hint: { action: { type: 'move', direction: 'east' } }, source: 'model', requestId: 'req-9' };
    useFake([{ status: 200, body: JSON.stringify(advice) }]);
    const client = createSeededClient();
    const before = cachedSnapshot(client);
    const { result } = renderHook(() => useSeer(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });

    act(() => result.current.ask());
    await waitFor(() => expect(result.current.advice?.source).toBe('model'));

    expect(cachedSnapshot(client)).toBe(before);
  });

  test('Load session sends a GET even for the active id', async () => {
    const answer = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
    const fake = useFake([answer, answer]);
    const client = createSeededClient();
    client.removeQueries({ queryKey: sessionKey(SESSION_ID) });
    const { result } = renderHook(() => useSessionSnapshot(SESSION_ID), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    await act(() => result.current.reload());

    expect(fake.requests.map((request) => request.init.method)).toEqual(['GET', 'GET']);
  });
});
