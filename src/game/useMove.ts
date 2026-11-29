// One move at a time. Each click makes its own Idempotency-Key; Try again re-sends the same one only when the
// result of the first try is unknown (ADR-0007).
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { useRef, useState, type MutableRefObject } from 'react';
import { ApiRequestError, asApiRequestError } from '../api/errors';
import type { Direction, MoveResult } from '../api/sessionApi';
import { isAppBug } from '../copy/messages';
import type { BumpCue } from '../motion/bump';
import { describeMove } from './announce';
import { makeSender, type Tracking } from './moveSender';
import { acceptedEntry, type ShipLogEntry } from './shipLog';
import {
  bumpFor,
  confirmedState,
  isResultUnknown,
  isWinningMove,
  keepMoveResult,
  newMoveRequest,
  recoverFromMoveError,
  rejectionEntryFor,
  reportAppBug,
  retryOf,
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
  /** Forgets the request Try again would re-send (called when another session is opened: its key belongs to the old one). */
  forgetLastRequest: () => void;
  /** The nudge after a blocked move (ILLEGAL_ACTION only), else null. A new move clears it; so does clearBump (New game, Load). */
  bump: BumpCue | null;
  clearBump: () => void;
  /** Words for the status line after the last accepted move ("" until one is accepted). */
  announcement: string;
}

/** What a move tells the rest of the page. The default tells nobody (tests of the hook alone). */
export interface MoveListeners {
  /** Called once when a move accepted on this page takes the voyage to won. */
  onWon: () => void;
  /** Called with the log line of an accepted move (never a replay) or of a move the game rules refused. */
  onLog: (entry: ShipLogEntry) => void;
  /** Called when the server says the session does not exist (NOT_FOUND on a move): the saved id is useless. */
  onSessionGone: () => void;
}

// The server does not know this session (plan 3.4): a move on it also forgets the saved id.
const SESSION_GONE_CODE = 'NOT_FOUND';

const NO_LISTENERS: MoveListeners = {
  onWon: (): void => undefined,
  onLog: (): void => undefined,
  onSessionGone: (): void => undefined,
};

type MoveMutation = UseMutationResult<MoveResult, Error, MoveRequest>;

/** What the mutation tells the screen when a move is accepted. */
interface MoveOutcomeSetters {
  setRefreshFailed: (failed: boolean) => void;
  setAnnouncement: (text: string) => void;
  setBump: (cue: BumpCue | null) => void;
}

function useMoveMutation(
  sessionId: string,
  tracking: MutableRefObject<Tracking>,
  setters: MoveOutcomeSetters,
  listeners: MoveListeners,
): MoveMutation {
  const client = useQueryClient();
  return useMutation<MoveResult, Error, MoveRequest>({
    mutationFn: (request) => sendGuardedMove(client, sessionId, request),
    onSuccess: async (result, request) => {
      tracking.current.lastRequest = null; // an accepted move is never re-sent
      setters.setAnnouncement(describeMove(request.direction, request.before, result.snapshot.session.state));
      if (!result.replayed) {
        listeners.onLog(acceptedEntry(request, result.snapshot.session));
      }
      if (isWinningMove(request.before, result.snapshot.session.state)) {
        listeners.onWon();
      }
      setters.setRefreshFailed(!(await keepMoveResult(client, sessionId, result)));
    },
    onError: async (error, request) => {
      setters.setBump(bumpFor(client, sessionId, request, error));
      const entry = rejectionEntryFor(client, sessionId, request, error);
      if (entry !== null) {
        listeners.onLog(entry);
      }
      if (error instanceof ApiRequestError && isAppBug(error)) {
        reportAppBug(error);
      }
      if (error instanceof ApiRequestError && error.code === SESSION_GONE_CODE) {
        listeners.onSessionGone();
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

export function useMove(sessionId: string, busy: BusyControl, listeners: MoveListeners = NO_LISTENERS): MoveHook {
  const client = useQueryClient();
  const tracking = useRef<Tracking>({ lastRequest: null, inFlight: false });
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [bump, setBump] = useState<BumpCue | null>(null);
  // The ref alone does not redraw the screen, so forgetting it also bumps this counter.
  const [, setForgotten] = useState(0);
  const mutation = useMoveMutation(sessionId, tracking, { setRefreshFailed, setAnnouncement, setBump }, listeners);
  useEndBusyWhenSettled(mutation, busy.end);
  const send = makeSender(tracking, mutation.mutate, busy, () => {
    setRefreshFailed(false);
    setBump(null);
  });

  const error = asApiRequestError(mutation.error);
  return {
    move: (direction, failNext) => send(newMoveRequest(client, sessionId, direction, failNext)),
    tryAgain: () => {
      const last = tracking.current.lastRequest;
      if (last !== null) {
        send(retryOf(last, confirmedState(client, sessionId)));
      }
    },
    isPending: mutation.isPending,
    error,
    bugNotice: error !== null && isAppBug(error),
    canTryAgain: error !== null && isResultUnknown(error) && tracking.current.lastRequest !== null,
    refreshFailed,
    clearRefreshFailed: () => setRefreshFailed(false),
    bump,
    clearBump: () => setBump(null),
    forgetLastRequest: () => {
      tracking.current.lastRequest = null;
      setForgotten((count) => count + 1);
    },
    announcement,
  };
}
