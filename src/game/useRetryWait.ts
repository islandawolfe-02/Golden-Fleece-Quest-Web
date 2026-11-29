// A 429 or a 503 STORE_UNAVAILABLE locks the compass and the seer for the server's Retry-After (plan 3.4).
// The deadline is its own state: it starts when the error arrives and does not depend on which error is on screen,
// so New game or Load session cannot unlock the controls early. There is no automatic resend: the player decides.
import { useEffect, useRef, useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import { retryWaitSeconds } from '../copy/messages';

const MILLISECONDS_PER_SECOND = 1000;

/** True while the controls must stay locked. Pass every error source (move, seer, open); each new one starts its wait. */
export function useRetryWait(errors: (ApiRequestError | null)[]): boolean {
  const [isLocked, setIsLocked] = useState(false);
  // Errors whose wait has already been started, by identity, so a re-render never starts it twice.
  const started = useRef(new WeakSet<ApiRequestError>());
  const lockEndsAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The list is a new array on every render, so this runs each time; `started` makes the repeats harmless.
  useEffect(() => {
    for (const error of errors) {
      const seconds = retryWaitSeconds(error);
      if (error === null || seconds === null || started.current.has(error)) {
        continue;
      }
      started.current.add(error);
      // Two waits at once end at the later deadline.
      const endsAt = Date.now() + seconds * MILLISECONDS_PER_SECOND;
      if (endsAt > lockEndsAt.current) {
        lockEndsAt.current = endsAt;
        if (timer.current !== null) {
          clearTimeout(timer.current);
        }
        timer.current = setTimeout(() => setIsLocked(false), seconds * MILLISECONDS_PER_SECOND);
      }
      setIsLocked(true);
    }
  }, [errors]);

  // Only when the page goes away: a timer must not outlive it.
  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  return isLocked;
}
