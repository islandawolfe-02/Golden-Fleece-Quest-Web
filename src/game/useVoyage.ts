// What happens during a voyage: moves, the seer, the "fail next save" tick, and which error is on screen.
import { useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import type { HintAdvice } from '../api/types';
import type { BusyControl } from './useBusy';
import { useMove, type MoveHook } from './useMove';
import { useSeer, type SeerResult } from './useSeer';

/** Whose answer the notice shows: the most recent action wins, so an old error never outlives a newer click. */
type Actor = 'open' | 'move' | 'seer' | null;

export interface Voyage {
  moveTo: (direction: Direction) => void;
  ask: () => void;
  /** Call when New game or Load session is clicked: their error is the one to show, and old advice goes. */
  markOpen: () => void;
  failNext: boolean;
  setFailNext: (failNext: boolean) => void;
  advice: HintAdvice | null;
  error: ApiRequestError | null;
  /** An accepted move that could not be confirmed by a fresh read. */
  refreshFailed: boolean;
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

export function useVoyage(sessionId: string, busy: BusyControl, openError: ApiRequestError | null): Voyage {
  const [actor, setActor] = useState<Actor>(null);
  const [failNext, setFailNext] = useState(false);
  const move = useMove(sessionId, busy);
  const seer = useSeer(sessionId, busy);

  return {
    moveTo: (direction) => {
      setActor('move');
      seer.clear(); // advice is for the position it was asked at
      move.move(direction, failNext);
      setFailNext(false); // the failure hook applies to one request only (supplied rule)
    },
    ask: () => {
      setActor('seer');
      seer.ask();
    },
    markOpen: () => {
      setActor('open');
      seer.clear();
    },
    failNext,
    setFailNext,
    advice: seer.advice,
    error: errorOf(actor, openError, move, seer),
    refreshFailed: move.refreshFailed,
  };
}
