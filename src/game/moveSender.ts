// The "one request at a time" part of useMove: what is remembered between clicks, and the function that sends.
import type { MutableRefObject } from 'react';
import type { BusyControl } from './useBusy';
import type { MoveRequest } from './moveSupport';

/** What useMove remembers between clicks. Refs, because both are read in the same tick as the click. */
export interface Tracking {
  /** The request Try again would re-send. Cleared whenever re-sending could repeat or contradict a move. */
  lastRequest: MoveRequest | null;
  /** Set synchronously, so a double click in one tick sends one move (mutation.isPending lags a render). */
  inFlight: boolean;
}

/** Makes the function that sends one request unless another is in flight. It returns true when the request was sent. */
export function makeSender(
  tracking: MutableRefObject<Tracking>,
  mutate: (request: MoveRequest) => void,
  busy: BusyControl,
  clearLastOutcome: () => void,
): (request: MoveRequest) => boolean {
  return (request) => {
    if (tracking.current.inFlight) {
      return false;
    }
    tracking.current.inFlight = true;
    tracking.current.lastRequest = request;
    clearLastOutcome(); // a new move starts clean: no refresh notice and no nudge; its own outcome sets them again
    busy.begin();
    mutate(request);
    return true;
  };
}
