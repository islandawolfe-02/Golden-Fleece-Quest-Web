// New game and Load session: both read a whole session from the server and make it the active one.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { asApiRequestError, type ApiRequestError } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, startSession } from '../api/sessionApi';
import type { SessionSnapshot } from '../api/types';
import type { BusyControl } from './useBusy';

export interface OpenSession {
  newGame: () => void;
  /** Always sends a GET, even for the id that is already active (plan 2.1). */
  load: (sessionId: string) => void;
  error: ApiRequestError | null;
}

export function useOpenSession(boardId: string, busy: BusyControl, onOpened: (sessionId: string) => void): OpenSession {
  const client = useQueryClient();
  const [error, setError] = useState<ApiRequestError | null>(null);

  async function open(work: () => Promise<SessionSnapshot>): Promise<void> {
    busy.begin();
    setError(null);
    try {
      const snapshot = await work();
      // Busy ends in the render that shows this snapshot (useBusy watches the snapshot time).
      client.setQueryData(sessionKey(snapshot.session.sessionId), snapshot);
      onOpened(snapshot.session.sessionId);
    } catch (failure) {
      setError(asApiRequestError(failure));
      busy.end();
    }
  }

  return {
    newGame: () => void open(() => startSession(boardId)),
    load: (sessionId) => void open(() => getSession(sessionId.trim())),
    error,
  };
}
