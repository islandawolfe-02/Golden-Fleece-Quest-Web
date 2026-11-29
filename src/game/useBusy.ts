// The busy flag the supplied checker waits on (plan 4.3). It is set synchronously in the click handler, so it is
// already true when click() returns, and it clears only after a newer snapshot has been rendered.
import { useCallback, useEffect, useState } from 'react';

/** What useMove needs from the busy flag. */
export interface BusyControl {
  begin: () => void;
  end: () => void;
}

export interface Busy extends BusyControl {
  isBusy: boolean;
}

/** snapshotUpdatedAt is the session query dataUpdatedAt: a new value means a new snapshot was rendered. */
export function useBusy(snapshotUpdatedAt: number): Busy {
  const [isBusy, setIsBusy] = useState(false);
  const begin = useCallback((): void => setIsBusy(true), []);
  const end = useCallback((): void => setIsBusy(false), []);

  // The effect runs after the render that shows the new snapshot, so busy never hides before the new position.
  useEffect(() => {
    setIsBusy(false);
  }, [snapshotUpdatedAt]);

  return { isBusy, begin, end };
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
