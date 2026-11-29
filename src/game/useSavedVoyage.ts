// What this browser remembers about the active voyage (plan 4.2): its id, so a reload can open it again.
import { useEffect, useRef } from 'react';
import { forgetShipLog } from './shipLog';
import { readStored, removeStored, SESSION_STORAGE_KEY, writeStored } from './storage';

/** Called each time a session becomes active. A New game also drops the previous session's saved log (the server keeps that session). */
export function rememberOpened(sessionId: string, isNewGame: boolean, previousId: string | null): void {
  if (isNewGame && previousId !== null && previousId !== sessionId) {
    forgetShipLog(previousId);
  }
  writeStored(SESSION_STORAGE_KEY, sessionId);
}

/** Called when the server no longer knows the saved id. */
export function forgetSavedId(): void {
  removeStored(SESSION_STORAGE_KEY);
}

/** Once, when the page loads: opens the saved voyage, if there is one. */
export function useResumeOnLoad(resume: (savedId: string) => void): void {
  // A ref, so React's development double run of effects still resumes only once.
  const hasTried = useRef(false);
  useEffect(() => {
    if (hasTried.current) {
      return;
    }
    hasTried.current = true;
    const savedId = readStored(SESSION_STORAGE_KEY);
    if (savedId !== null && savedId.trim() !== '') {
      resume(savedId);
    }
  }, [resume]);
}
