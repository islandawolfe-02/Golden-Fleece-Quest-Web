// One move at a time. Each click makes its own Idempotency-Key; Try again re-sends the same one only when the
// result of the first try is unknown (ADR-0007).
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { useRef, useState, type MutableRefObject } from 'react';
import { ApiRequestError, asApiRequestError } from '../api/errors';
import type { Direction, MoveResult } from '../api/sessionApi';
import { isAppBug } from '../copy/messages';
import { describeMove } from './announce';
import {
  isResultUnknown,
  keepMoveResult,
  newMoveRequest,
  recoverFromMoveError,
  reportAppBug,
  sendGuardedMove,
  type MoveRequest,
} from './moveSupport';
import { useEndBusyWhenSettled, type BusyControl } from './useBusy';

export interface MoveHook {
  /** Returns false when nothing was sent (another move is still in flight). */
  move: (direction: Direction, failNext: boolean) => boolean;
  tryAgain: () => void;
  isPending: boolean;
  error: ApiRequestError | null;
  /** True when the failure was our own bug: show the sail-again notice. */
  bugNotice: boolean;
  /** True when the last move's result is unknown, so Try again may re-send it with the same key. */
  canTryAgain: boolean;
  /** True when an accepted move could not be confirmed by a fresh read: the screen may be one move behind. */
  refreshFailed: boolean;
  /** Clears the refresh notice (called by New game and Load session). */
  clearRefreshFailed: () => void;
  /** Words for the status line after the last accepted move ("" until one is accepted). */
  announcement: string;
}

/** What useMove remembers between clicks. Refs, because both are read in the same tick as the click. */
interface Tracking {
  /** The request Try again would re-send. Cleared whenever re-sending could repeat or contradict a move. */
  lastRequest: MoveRequest | null;
  /** Set synchronously, so a double click in one tick sends one move (mutation.isPending lags a render). */
  inFlight: boolean;
}

type MoveMutation = UseMutationResult<MoveResult, Error, MoveRequest>;

/** What the mutation tells the screen when a move is accepted. */
interface MoveOutcomeSetters {
  setRefreshFailed: (failed: boolean) => void;
  setAnnouncement: (text: string) => void;
}

function useMoveMutation(
  sessionId: string,
  tracking: MutableRefObject<Tracking>,
  setters: MoveOutcomeSetters,
): MoveMutation {
  const client = useQueryClient();
  return useMutation<MoveResult, Error, MoveRequest>({
    mutationFn: (request) => sendGuardedMove(client, sessionId, request),
    onSuccess: async (result, request) => {
      tracking.current.lastRequest = null; // an accepted move is never re-sent
      setters.setAnnouncement(describeMove(request.direction, request.before, result.snapshot.session.state));
      setters.setRefreshFailed(!(await keepMoveResult(client, sessionId, result)));
    },
    onError: async (error) => {
      if (error instanceof ApiRequestError && isAppBug(error)) {
        reportAppBug(error);
      }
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

export function useMove(sessionId: string, busy: BusyControl): MoveHook {
  const client = useQueryClient();
  const tracking = useRef<Tracking>({ lastRequest: null, inFlight: false });
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const mutation = useMoveMutation(sessionId, tracking, { setRefreshFailed, setAnnouncement });
  useEndBusyWhenSettled(mutation, busy.end);

  /** Returns true when the request was sent. */
  function send(request: MoveRequest): boolean {
    if (tracking.current.inFlight) {
      return false;
    }
    tracking.current.inFlight = true;
    tracking.current.lastRequest = request;
    setRefreshFailed(false); // a new move starts clean; its own outcome sets the notice again
    busy.begin();
    mutation.mutate(request);
    return true;
  }

  const error = asApiRequestError(mutation.error);
  return {
    move: (direction, failNext) => send(newMoveRequest(client, sessionId, direction, failNext)),
    tryAgain: () => {
      if (tracking.current.lastRequest !== null) {
        send(tracking.current.lastRequest);
      }
    },
    isPending: mutation.isPending,
    error,
    bugNotice: error !== null && isAppBug(error),
    canTryAgain: error !== null && isResultUnknown(error),
    refreshFailed,
    clearRefreshFailed: () => setRefreshFailed(false),
    announcement,
  };
}
