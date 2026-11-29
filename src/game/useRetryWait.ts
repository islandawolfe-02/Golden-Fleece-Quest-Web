// A 429 or a 503 STORE_UNAVAILABLE locks the compass and the seer for the server's Retry-After (plan 3.4).
// There is no automatic resend: when the wait ends the player decides.
import { useEffect, useState } from 'react';
import type { ApiRequestError } from '../api/errors';
import { retryWaitSeconds } from '../copy/messages';

const MILLISECONDS_PER_SECOND = 1000;

/** True while the controls must stay locked. Each new error starts its own wait. */
export function useRetryWait(error: ApiRequestError | null): boolean {
  // The error whose wait has run out. Compared by identity, so a newer error is never mistaken for an old one.
  const [finished, setFinished] = useState<ApiRequestError | null>(null);
  const seconds = retryWaitSeconds(error);

  useEffect(() => {
    if (error === null || seconds === null) {
      return undefined;
    }
    const timer = setTimeout(() => setFinished(error), seconds * MILLISECONDS_PER_SECOND);
    return () => clearTimeout(timer);
  }, [error, seconds]);

  return seconds !== null && finished !== error;
}
