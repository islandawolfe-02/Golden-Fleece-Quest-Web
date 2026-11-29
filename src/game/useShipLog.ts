// The ship's log on screen: the entries of the active session, saved in localStorage as they are added (plan 3.5).
import { useState } from 'react';
import { appendCapped, loadShipLog, saveShipLog, type ShipLogEntry } from './shipLog';

interface Stored {
  sessionId: string;
  entries: ShipLogEntry[];
  /** "Voyage resumed at day N": set when a voyage is loaded, gone as soon as the next entry is added. */
  resumedDay: number | null;
}

export interface ShipLog {
  entries: ShipLogEntry[];
  resumedDay: number | null;
  /** Adds an entry to the log of the given session. */
  add: (sessionId: string, entry: ShipLogEntry) => void;
  /** Notes that a saved voyage was opened again at this day. */
  markResumed: (sessionId: string, day: number) => void;
}

/** The saved log of a session, read from localStorage once. */
function readLog(sessionId: string): Stored {
  return { sessionId, entries: loadShipLog(sessionId), resumedDay: null };
}

export function useShipLog(sessionId: string): ShipLog {
  const [stored, setStored] = useState<Stored>({ sessionId, entries: [], resumedDay: null });
  // When the active session changes, the memory is read again from localStorage, once. Nothing of the old session stays
  // in memory, so a log that New game removed can never come back (and never be written back by the next move).
  // Setting state while rendering is the documented way to reset state when an input changes.
  if (stored.sessionId !== sessionId) {
    setStored(readLog(sessionId));
  }

  /** The memory for the session an update is about. It is the active one, except when an old move answers late. */
  function base(previous: Stored, id: string): Stored {
    return previous.sessionId === id ? previous : readLog(id);
  }

  return {
    entries: stored.sessionId === sessionId ? stored.entries : [],
    resumedDay: stored.sessionId === sessionId ? stored.resumedDay : null,
    add: (id, entry) => {
      setStored((previous) => {
        const entries = appendCapped(base(previous, id).entries, entry);
        saveShipLog(id, entries);
        return { sessionId: id, entries, resumedDay: null };
      });
    },
    markResumed: (id, day) => {
      setStored((previous) => ({ ...base(previous, id), resumedDay: day }));
    },
  };
}
