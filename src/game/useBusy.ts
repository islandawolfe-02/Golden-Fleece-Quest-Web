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
