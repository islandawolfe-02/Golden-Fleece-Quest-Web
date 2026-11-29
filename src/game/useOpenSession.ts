// New game and Load session: both read a whole session from the server and make it the active one.
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { asApiRequestError, type ApiRequestError } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, startSession } from '../api/sessionApi';
import type { SessionSnapshot } from '../api/types';
import type { OpenBusyControl } from './useBusy';

/** opened: the session is now active. failed: the server or network said no. ignored: another open was already running. */
export type OpenResult = { outcome: 'opened'; snapshot: SessionSnapshot } | { outcome: 'failed'; error: ApiRequestError | null } | { outcome: 'ignored' };

const IGNORED: OpenResult = { outcome: 'ignored' };

export interface OpenSession {
  newGame: () => Promise<OpenResult>;
  /** Always sends a GET, even for the id that is already active (plan 2.1). */
  /** Error codes in quietCodes are returned in the result but not shown (the caller tells the player another way). */
  load: (sessionId: string, quietCodes?: string[]) => Promise<OpenResult>;
  error: ApiRequestError | null;
}

/** Busy ends in the render that shows THIS snapshot: it is matched by the time setQueryData stored it. */
function endBusyWhenRendered(busy: OpenBusyControl, storedAt: number | undefined): void {
  if (storedAt === undefined) {
    busy.end();
    return;
  }
  busy.endOpenAt(storedAt);
}

export function useOpenSession(boardId: string, busy: OpenBusyControl, onOpened: (sessionId: string, isNewGame: boolean) => void): OpenSession {
  const client = useQueryClient();
  const [error, setError] = useState<ApiRequestError | null>(null);
  // A ref, so a second call in the same tick (a double click) is seen before the first render.
  const isOpening = useRef(false);

  async function open(work: () => Promise<SessionSnapshot>, isNewGame: boolean, quietCodes: string[] = []): Promise<OpenResult> {
    if (isOpening.current) {
      return IGNORED;
    }
    isOpening.current = true;
    busy.beginOpen();
    setError(null);
    try {
      const snapshot = await work();
      const key = sessionKey(snapshot.session.sessionId);
      client.setQueryData(key, snapshot);
      onOpened(snapshot.session.sessionId, isNewGame);
      endBusyWhenRendered(busy, client.getQueryState(key)?.dataUpdatedAt);
      return { outcome: 'opened', snapshot };
    } catch (failure) {
      const failureError = asApiRequestError(failure);
      setError(failureError !== null && quietCodes.includes(failureError.code) ? null : failureError);
      busy.end();
      return { outcome: 'failed', error: failureError };
    } finally {
      isOpening.current = false;
    }
  }

  return {
    newGame: () => open(() => startSession(boardId), true),
    load: (sessionId, quietCodes) => open(() => getSession(sessionId.trim()), false, quietCodes),
    error,
  };
}
