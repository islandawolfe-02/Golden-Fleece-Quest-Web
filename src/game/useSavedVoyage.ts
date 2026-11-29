// What this browser remembers about the active voyage (plan 4.2): its id, so a reload can open it again.
import { useEffect, useRef, useState } from 'react';
import { isSafeId } from '../api/sessionApi';
import { forgetVisited } from './fog';
import { forgetShipLog } from './shipLog';
import { readStored, removeStored, SESSION_STORAGE_KEY, writeStored } from './storage';

/** Called each time a session becomes active. A New game also drops the previous session's saved log. Only a safe id is saved. */
export function rememberOpened(sessionId: string, isNewGame: boolean, previousId: string | null): void {
  if (isNewGame && previousId !== null && previousId !== sessionId) {
    forgetShipLog(previousId);
    forgetVisited(previousId);
  }
  if (isSafeId(sessionId)) {
    writeStored(SESSION_STORAGE_KEY, sessionId);
  }
}

/** Called when the server no longer knows the saved id. */
export function forgetSavedId(): void {
  removeStored(SESSION_STORAGE_KEY);
}

/** The saved voyage id with its spaces trimmed (once, here), or null when nothing usable is saved. */
export function readSavedVoyageId(): string | null {
  const saved = readStored(SESSION_STORAGE_KEY);
  if (saved === null || saved.trim() === '') {
    return null;
  }
  return saved.trim();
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
    const savedId = readSavedVoyageId();
    if (savedId !== null) {
      resume(savedId);
    }
  }, [resume]);
}

/** What the page says about the voyage saved before a reload: nothing, "it was forgotten", or "it is kept but would not open". */
type SavedVoyageNotice = 'none' | 'gone' | 'kept';

export interface SavedVoyageNotes {
  isGone: boolean;
  isKept: boolean;
  /** The saved voyage is not on the server: forget it and say so. */
  onGone: () => void;
  /** The saved voyage failed to open for another reason (an outage): keep it, and offer to forget it. */
  onKept: () => void;
  /** A voyage was opened: the notice has done its job. */
  clear: () => void;
  /** The player chose to forget the kept voyage. */
  forget: () => void;
}

export function useSavedVoyageNotes(clearIdBox: () => void): SavedVoyageNotes {
  const [notice, setNotice] = useState<SavedVoyageNotice>('none');
  return {
    isGone: notice === 'gone',
    isKept: notice === 'kept',
    onGone: () => {
      forgetSavedId();
      setNotice('gone');
    },
    onKept: () => setNotice('kept'),
    clear: () => setNotice('none'),
    forget: () => {
      forgetSavedId();
      clearIdBox();
      setNotice('none');
    },
  };
}
