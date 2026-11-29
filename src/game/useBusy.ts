// The busy flag the supplied checker waits on (plan 4.3). It is set synchronously in the click handler, so it is
// already true when click() returns, and it clears only after the outcome has been rendered.
import { useCallback, useEffect, useState } from 'react';

/** What a move or a hint needs: busy ends when the mutation settles (see useEndBusyWhenSettled). */
export interface BusyControl {
  begin: () => void;
  end: () => void;
}

/** What New game and Load session need: busy ends when the open's own snapshot has been rendered. */
export interface OpenBusyControl {
  beginOpen: () => void;
  /** The open has answered and its snapshot was stored with this time: busy ends when THAT snapshot is rendered. */
  endOpenAt: (snapshotUpdatedAt: number) => void;
  end: () => void;
}

export interface Busy extends BusyControl, OpenBusyControl {
  isBusy: boolean;
}

/** snapshotUpdatedAt is the session query dataUpdatedAt: a new value means a new snapshot was rendered. */
export function useBusy(snapshotUpdatedAt: number): Busy {
  const [isBusy, setIsBusy] = useState(false);
  // The exact snapshot time an open is waiting to see. Matching the exact time (not "any newer one") means a
  // refetch of the old session cannot end busy early. A move never waits for a snapshot: its read of the live
  // ETag before the send also changes the snapshot time, while the POST is still in flight.
  const [waitingFor, setWaitingFor] = useState<number | null>(null);
  const begin = useCallback((): void => {
    setWaitingFor(null);
    setIsBusy(true);
  }, []);
  const end = useCallback((): void => {
    setWaitingFor(null);
    setIsBusy(false);
  }, []);
  const endOpenAt = useCallback((updatedAt: number): void => setWaitingFor(updatedAt), []);

  // The effect runs after the render that shows the snapshot, so busy never hides before the new position.
  useEffect(() => {
    if (waitingFor !== null && snapshotUpdatedAt === waitingFor) {
      setWaitingFor(null);
      setIsBusy(false);
    }
  }, [waitingFor, snapshotUpdatedAt]);

  return { isBusy, begin, beginOpen: begin, endOpenAt, end };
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
