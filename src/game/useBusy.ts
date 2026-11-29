// The busy flag the supplied checker waits on (plan 4.3). It is set synchronously in the click handler, so it is
// already true when click() returns, and it clears only after the outcome has been rendered.
import { useCallback, useEffect, useRef, useState } from 'react';

/** What a move or a hint needs: busy ends when the mutation settles (see useEndBusyWhenSettled). */
export interface BusyControl {
  begin: () => void;
  end: () => void;
}

/** What New game and Load session need: busy ends when a newer snapshot has been rendered. */
export interface OpenBusyControl {
  beginOpen: () => void;
  end: () => void;
}

export interface Busy extends BusyControl, OpenBusyControl {
  isBusy: boolean;
}

/** snapshotUpdatedAt is the session query dataUpdatedAt: a new value means a new snapshot was rendered. */
export function useBusy(snapshotUpdatedAt: number): Busy {
  const [isBusy, setIsBusy] = useState(false);
  // Only an open (New game, Load session) ends on a new snapshot. A move must not: its read of the live ETag
  // before the send also changes the snapshot time, while the POST is still in flight.
  const endsOnSnapshot = useRef(false);
  const begin = useCallback((): void => {
    endsOnSnapshot.current = false;
    setIsBusy(true);
  }, []);
  const beginOpen = useCallback((): void => {
    endsOnSnapshot.current = true;
    setIsBusy(true);
  }, []);
  const end = useCallback((): void => setIsBusy(false), []);

  // The effect runs after the render that shows the new snapshot, so busy never hides before the new position.
  useEffect(() => {
    if (endsOnSnapshot.current) {
      endsOnSnapshot.current = false;
      setIsBusy(false);
    }
  }, [snapshotUpdatedAt]);

  return { isBusy, begin, beginOpen, end };
}

/**
 * For a mutation (a move or a hint): busy ends in the render that shows its outcome, the new snapshot, the advice or
 * the error, whatever the outcome was. Ending it from a callback would be one render too early.
 */
export function useEndBusyWhenSettled(mutation: { status: string; submittedAt: number }, endBusy: () => void): void {
  const { status, submittedAt } = mutation;
  useEffect(() => {
    // Only a FINISHED mutation ends busy. A reset (status idle, for example when old advice is cleared at the start
    // of a move) must not: it would end the busy flag the click has just set.
    if (status === 'success' || status === 'error') {
      endBusy();
    }
  }, [status, submittedAt, endBusy]);
}
