// What happens during a voyage: moves, the seer, the "fail next save" tick, and which error is on screen.
import { useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import type { GameState, HintAdvice } from '../api/types';
import type { BumpCue } from '../motion/bump';
import { describeOpened } from './announce';
import type { BusyControl } from './useBusy';
import { useCelebration } from '../motion/useCelebration';
import { useMove, type MoveHook } from './useMove';
import { useShipLog, type ShipLog } from './useShipLog';
import { useRetryWait } from './useRetryWait';
import { useSeer, type SeerResult } from './useSeer';

/** Whose answer the notice shows: the most recent action wins, so an old error never outlives a newer click. */
type Actor = 'open' | 'move' | 'seer' | null;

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
  /** The Argo nudges toward the rock after a blocked move; null otherwise. */
  bump: BumpCue | null;
  /** An accepted move that could not be confirmed by a fresh read. */
  refreshFailed: boolean;
  /** One short sentence for the polite status line: the latest action's result, or its error message. */
  statusText: string;
}

function errorOf(actor: Actor, openError: ApiRequestError | null, move: MoveHook, seer: SeerResult): ApiRequestError | null {
  if (actor === 'open') {
    return openError;
  }
  if (actor === 'move') {
    return move.error;
  }
  return actor === 'seer' ? seer.error : null;
}

function statusOf(actor: Actor, error: ApiRequestError | null, move: MoveHook, openedText: string): string {
  // An error is announced once, by the alert in #error; the polite line stays empty so it is not said twice.
  if (error !== null) {
    return '';
  }
  if (actor === 'move') {
    return move.announcement;
  }
  // The seer's words are in #hint-result, which is a live region itself.
  return actor === 'open' ? openedText : '';
}

/** What New game and Load session tell the voyage: whose error to show, and what to forget once the open worked. */
function makeOpenHandlers(
  setActor: (actor: Actor) => void,
  setOpenedText: (text: string) => void,
  seer: SeerResult,
  move: MoveHook,
  requestCompassFocus: () => void,
): Pick<Voyage, 'markOpen' | 'openSucceeded'> {
  return {
    markOpen: () => {
      setActor('open');
      setOpenedText('');
    },
    openSucceeded: (openedState) => {
      setOpenedText(describeOpened(openedState));
      seer.clear();
      move.clearRefreshFailed();
      move.clearBump();
      move.forgetLastRequest(); // an old session's request must never be re-sent into the new one
      requestCompassFocus();
    },
  };
}

/** The two small switches of a voyage: the "fail next save" tick, and the counter that sends keyboard focus to the compass. */
function useVoyageFlags() {
  const [failNext, setFailNext] = useState(false);
  const [compassFocusTick, setCompassFocusTick] = useState(0);
  return { failNext, setFailNext, compassFocusTick, requestCompassFocus: () => setCompassFocusTick((tick) => tick + 1) };
}

/** The move hook, wired to the confetti (a win made on this page) and to the ship's log. */
function useLoggedMove(sessionId: string, busy: BusyControl, onSessionGone: () => void): { move: MoveHook; log: ShipLog } {
  const log = useShipLog(sessionId);
  const celebrateWin = useCelebration();
  const move = useMove(sessionId, busy, { onWon: celebrateWin, onLog: (entry) => log.add(sessionId, entry), onSessionGone });
  return { move, log };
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
