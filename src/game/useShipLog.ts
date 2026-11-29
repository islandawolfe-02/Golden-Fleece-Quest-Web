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

export function useShipLog(sessionId: string): ShipLog {
  const [stored, setStored] = useState<Stored>({ sessionId, entries: [], resumedDay: null });
  // When the active session changes, its saved log is read; until something is added there is nothing to keep in memory.
  const isCurrent = stored.sessionId === sessionId;
  const current = isCurrent ? stored : { sessionId, entries: loadShipLog(sessionId), resumedDay: null };

  function base(previous: Stored, id: string): Stored {
    return previous.sessionId === id ? previous : { sessionId: id, entries: loadShipLog(id), resumedDay: null };
  }

  return {
    entries: current.entries,
    resumedDay: current.resumedDay,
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
