// One move at a time. Each click makes its own Idempotency-Key; Try again re-sends the same one (ADR-0007).
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { ApiRequestError, asApiRequestError } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, sendMove, type Direction, type MoveResult } from '../api/sessionApi';
import type { SessionSnapshot } from '../api/types';
import type { BusyControl } from './useBusy';

const STALE_VERSION_STATUS = 412;
// Errors that mean the app itself sent a bad request (plan 3.4): one key per click, so these should never happen.
const BUG_CODES = ['IDEMPOTENCY_KEY_REUSED', 'INVALID_REQUEST', 'PAYLOAD_TOO_LARGE'];

interface MoveRequest {
  direction: Direction;
  key: string;
  failNext: boolean;
}

export interface MoveHook {
  move: (direction: Direction, failNext: boolean) => void;
  tryAgain: () => void;
  isPending: boolean;
  error: ApiRequestError | null;
  /** True when the failure was our own bug: show the sail-again notice. */
  bugNotice: boolean;
}

function latestEtag(client: QueryClient, sessionId: string): string | null {
  return client.getQueryData<SessionSnapshot>(sessionKey(sessionId))?.etag ?? null;
}

/** Reads the session again from the server (works whether or not a screen is watching it). */
function refetchSession(client: QueryClient, sessionId: string): Promise<SessionSnapshot> {
  return client.fetchQuery({ queryKey: sessionKey(sessionId), queryFn: () => getSession(sessionId), staleTime: 0 });
}

/** The response is the truth: it replaces the cache entry. Busy clears when this snapshot is rendered. */
async function keepMoveResult(client: QueryClient, sessionId: string, result: MoveResult): Promise<void> {
  client.setQueryData(sessionKey(sessionId), result.snapshot);
  if (result.replayed) {
    // A replayed body carries an old ETag, so read the live one before the next move.
    await refetchSession(client, sessionId);
  }
}

/** A 412 means another tab moved: show the live state. The rejected move is NOT replayed. Other errors change nothing. */
async function recoverFromMoveError(client: QueryClient, sessionId: string, error: Error): Promise<void> {
  if (error instanceof ApiRequestError && error.status === STALE_VERSION_STATUS) {
    await refetchSession(client, sessionId);
  }
}

export function useMove(sessionId: string, busy: BusyControl): MoveHook {
  const client = useQueryClient();
  const lastRequest = useRef<MoveRequest | null>(null);

  const mutation = useMutation<MoveResult, Error, MoveRequest>({
    mutationFn: (request) =>
      sendMove(sessionId, request.direction, request.key, latestEtag(client, sessionId), request.failNext),
    onSuccess: (result) => keepMoveResult(client, sessionId, result),
    onError: async (error) => {
      await recoverFromMoveError(client, sessionId, error);
      busy.end();
    },
  });

  function send(request: MoveRequest): void {
    lastRequest.current = request;
    busy.begin();
    mutation.mutate(request);
  }

  const error = asApiRequestError(mutation.error);
  return {
    move: (direction, failNext) => send({ direction, key: crypto.randomUUID(), failNext }),
    tryAgain: () => {
      if (lastRequest.current !== null) {
        send(lastRequest.current);
      }
    },
    isPending: mutation.isPending,
    error,
    bugNotice: error !== null && BUG_CODES.includes(error.code),
  };
}
