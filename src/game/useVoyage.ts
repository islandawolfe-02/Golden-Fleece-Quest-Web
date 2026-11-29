// What happens during a voyage: moves, the seer, the "fail next save" tick, and which error is on screen.
import { useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import type { GameState, HintAdvice } from '../api/types';
import type { BumpCue } from '../motion/bump';
import type { BusyControl } from './useBusy';
import type { ShipLog } from './useShipLog';
import { useRetryWait } from './useRetryWait';
import { useSeer } from './useSeer';
import { errorOf, makeOpenHandlers, statusOf, useLoggedMove, useVoyageFlags, type Actor } from './voyageParts';

export interface Voyage {
  moveTo: (direction: Direction) => void;
  ask: () => void;
  /** Call when New game or Load session is clicked: their error is the one to show from now on. */
  markOpen: () => void;
  /** Call when the open succeeded: old advice and the refresh notice go, and the opened text is worked out once. */
  openSucceeded: (state: GameState) => void;
  /** Goes up each time New game or Load session succeeds; the compass takes keyboard focus then. */
  compassFocusTick: number;
  failNext: boolean;
  setFailNext: (failNext: boolean) => void;
  advice: HintAdvice | null;
  error: ApiRequestError | null;
  /** A 429 or 503 wait is running: the compass, the seer and Try again stay locked until it ends. */
  isWaiting: boolean;
  /** The last move's result is unknown (the notice offers Try again). Only while a move's error is the one on screen. */
  canTryAgain: boolean;
  /** Re-sends the last move with the same Idempotency-Key. */
  tryAgain: () => void;
  /** The ship's log of the active session (saved in this browser). */
  log: ShipLog;
  /** The last direction sailed on this page, or null for a voyage that was only opened (used to say what wrecked the Argo). */
  lastDirection: Direction | null;
  /** The Argo nudges toward the rock after a blocked move; null otherwise. */
  bump: BumpCue | null;
  /** An accepted move that could not be confirmed by a fresh read. */
  refreshFailed: boolean;
  /** One short sentence for the polite status line: the latest action's result, or its error message. */
  statusText: string;
}

export function useVoyage(sessionId: string, busy: BusyControl, openError: ApiRequestError | null, onSessionGone: () => void): Voyage {
  const [actor, setActor] = useState<Actor>(null);
  // Said once when an open succeeds; a later refetch of the session must not announce it again.
  const [openedText, setOpenedText] = useState('');
  const flags = useVoyageFlags();
  const { move, log } = useLoggedMove(sessionId, busy, onSessionGone);
  const seer = useSeer(sessionId, busy);
  const error = errorOf(actor, openError, move, seer);
  // The wait follows the errors themselves, not the one on screen: New game cannot shorten a 429 wait.
  const isWaiting = useRetryWait([move.error, seer.error, openError]);

  return {
    moveTo: (direction) => {
      // A click that sends nothing (another move is in flight) must change nothing else on screen.
      if (!move.move(direction, flags.failNext)) {
        return;
      }
      setActor('move');
      seer.clear(); // advice is for the position it was asked at
      flags.setLastDirection(direction);
      flags.setFailNext(false); // the failure hook applies to one request only (supplied rule)
    },
    ask: () => {
      setActor('seer');
      seer.ask();
    },
    ...makeOpenHandlers(setActor, setOpenedText, seer, move, flags.requestCompassFocus),
    ...flags,
    log,
    isWaiting,
    canTryAgain: actor === 'move' && move.canTryAgain,
    tryAgain: move.tryAgain,
    advice: seer.advice,
    error,
    refreshFailed: move.refreshFailed,
    bump: move.bump,
    statusText: statusOf(actor, error, move, openedText),
  };
}
