// One move at a time. Each click makes its own Idempotency-Key; Try again re-sends the same one only when the
// result of the first try is unknown (ADR-0007).
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { ApiRequestError, asApiRequestError } from '../api/errors';
import type { Direction, MoveResult } from '../api/sessionApi';
import { newIdempotencyKey } from './idempotencyKey';
import {
  isResultUnknown,
  keepMoveResult,
  latestEtag,
  recoverFromMoveError,
  sendGuardedMove,
  type MoveRequest,
} from './moveSupport';
import type { BusyControl } from './useBusy';

// Errors that mean the app itself sent a bad request (plan 3.4): one key per click, so these should never happen.
const BUG_CODES = ['IDEMPOTENCY_KEY_REUSED', 'INVALID_REQUEST', 'PAYLOAD_TOO_LARGE'];

export interface MoveHook {
  move: (direction: Direction, failNext: boolean) => void;
  tryAgain: () => void;
  isPending: boolean;
  error: ApiRequestError | null;
  /** True when the failure was our own bug: show the sail-again notice. */
  bugNotice: boolean;
  /** True when an accepted move could not be confirmed by a fresh read: the screen may be one move behind. */
  refreshFailed: boolean;
}

/** What useMove remembers between clicks. Refs, because both are read in the same tick as the click. */
interface Tracking {
  /** The request Try again would re-send. Cleared whenever re-sending could repeat or contradict a move. */
  lastRequest: MoveRequest | null;
  /** Set synchronously, so a double click in one tick sends one move (mutation.isPending lags a render). */
  inFlight: boolean;
}

type MoveMutation = UseMutationResult<MoveResult, Error, MoveRequest>;

function useMoveMutation(
  sessionId: string,
  tracking: MutableRefObject<Tracking>,
  setRefreshFailed: (failed: boolean) => void,
): MoveMutation {
  const client = useQueryClient();
  return useMutation<MoveResult, Error, MoveRequest>({
    mutationFn: (request) => sendGuardedMove(client, sessionId, request),
    onSuccess: async (result) => {
      tracking.current.lastRequest = null; // an accepted move is never re-sent
      setRefreshFailed(!(await keepMoveResult(client, sessionId, result)));
    },
    onError: async (error) => {
      if (!isResultUnknown(error)) {
        tracking.current.lastRequest = null; // a definite answer: the next click is a new move with a new key
      }
      await recoverFromMoveError(client, sessionId, error);
    },
    onSettled: () => {
      tracking.current.inFlight = false;
    },
  });
}

/** Busy ends in the render that shows the outcome (the new snapshot, or the error), whatever the outcome was. */
function useEndBusyWhenSettled(mutation: MoveMutation, endBusy: () => void): void {
  const { status, submittedAt } = mutation;
  useEffect(() => {
    if (status !== 'pending') {
      endBusy();
    }
  }, [status, submittedAt, endBusy]);
}

export function useMove(sessionId: string, busy: BusyControl): MoveHook {
  const client = useQueryClient();
  const tracking = useRef<Tracking>({ lastRequest: null, inFlight: false });
  const [refreshFailed, setRefreshFailed] = useState(false);
  const mutation = useMoveMutation(sessionId, tracking, setRefreshFailed);
  useEndBusyWhenSettled(mutation, busy.end);

  function send(request: MoveRequest): void {
    if (tracking.current.inFlight) {
      return;
    }
    tracking.current.inFlight = true;
    tracking.current.lastRequest = request;
    busy.begin();
    mutation.mutate(request);
  }

  const error = asApiRequestError(mutation.error);
  return {
    move: (direction, failNext) =>
      send({ direction, key: newIdempotencyKey(), failNext, etag: latestEtag(client, sessionId) }),
    tryAgain: () => {
      if (tracking.current.lastRequest !== null) {
        send(tracking.current.lastRequest);
      }
    },
    isPending: mutation.isPending,
    error,
    bugNotice: error !== null && BUG_CODES.includes(error.code),
    refreshFailed,
  };
}
