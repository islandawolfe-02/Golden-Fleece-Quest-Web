// The small pieces of a voyage: whose error is on screen, the status line, what New game and Load session tell the voyage,
// the voyage's switches, and the move hook wired to the confetti and the ship's log. Split from useVoyage.ts to keep each file short.
import { useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import { useCelebration } from '../motion/useCelebration';
import { describeOpened } from './announce';
import type { BusyControl } from './useBusy';
import { useMove, type MoveHook } from './useMove';
import { useShipLog, type ShipLog } from './useShipLog';
import type { SeerResult } from './useSeer';
import type { Voyage } from './useVoyage';

/** Whose answer the notice shows: the most recent action wins, so an old error never outlives a newer click. */
export type Actor = 'open' | 'move' | 'seer' | null;

export function errorOf(actor: Actor, openError: ApiRequestError | null, move: MoveHook, seer: SeerResult): ApiRequestError | null {
  if (actor === 'open') {
    return openError;
  }
  if (actor === 'move') {
    return move.error;
  }
  return actor === 'seer' ? seer.error : null;
}

export function statusOf(actor: Actor, error: ApiRequestError | null, move: MoveHook, openedText: string): string {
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
export function makeOpenHandlers(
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

/** The small switches of a voyage: the "fail next save" tick, the counter that sends keyboard focus to the compass, and the last direction sailed. */
export function useVoyageFlags() {
  const [failNext, setFailNext] = useState(false);
  const [compassFocusTick, setCompassFocusTick] = useState(0);
  const [lastDirection, setLastDirection] = useState<Direction | null>(null);
  return {
    failNext,
    setFailNext,
    compassFocusTick,
    lastDirection,
    setLastDirection,
    // A voyage that was just opened has sailed nowhere yet, and the keyboard goes to the compass.
    requestCompassFocus: () => {
      setCompassFocusTick((tick) => tick + 1);
      setLastDirection(null);
    },
  };
}

/** The move hook, wired to the confetti (a win made on this page) and to the ship's log. */
export function useLoggedMove(sessionId: string, busy: BusyControl, onSessionGone: () => void): { move: MoveHook; log: ShipLog } {
  const log = useShipLog(sessionId);
  const celebrateWin = useCelebration();
  const move = useMove(sessionId, busy, { onWon: celebrateWin, onLog: (entry) => log.add(sessionId, entry), onSessionGone });
  return { move, log };
}
