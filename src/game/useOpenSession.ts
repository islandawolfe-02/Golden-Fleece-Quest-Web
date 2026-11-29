// New game and Load session: both read a whole session from the server and make it the active one.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { asApiRequestError, type ApiRequestError } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, startSession } from '../api/sessionApi';
import type { SessionSnapshot } from '../api/types';
import type { OpenBusyControl } from './useBusy';

export interface OpenSession {
  newGame: () => void;
  /** Always sends a GET, even for the id that is already active (plan 2.1). Resolves true when the session opened. */
  load: (sessionId: string) => Promise<boolean>;
  error: ApiRequestError | null;
}

export function useOpenSession(boardId: string, busy: OpenBusyControl, onOpened: (sessionId: string) => void): OpenSession {
  const client = useQueryClient();
  const [error, setError] = useState<ApiRequestError | null>(null);
  // A ref, so a second call in the same tick (a double click) is seen before the first render.
  const isOpening = useRef(false);

  async function open(work: () => Promise<SessionSnapshot>): Promise<boolean> {
    if (isOpening.current) {
      return false;
    }
    isOpening.current = true;
    busy.beginOpen();
    setError(null);
    try {
      const snapshot = await work();
      // Busy ends in the render that shows this snapshot (useBusy watches the snapshot time).
      client.setQueryData(sessionKey(snapshot.session.sessionId), snapshot);
      onOpened(snapshot.session.sessionId);
      return true;
    } catch (failure) {
      setError(asApiRequestError(failure));
      busy.end();
      return false;
    } finally {
      isOpening.current = false;
    }
  }

  return {
    newGame: () => void open(() => startSession(boardId)),
    load: (sessionId) => open(() => getSession(sessionId.trim())),
    error,
  };
}
