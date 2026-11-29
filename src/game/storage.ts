// The one place that touches localStorage. Every call is wrapped: private browsing, a full disk or a blocked storage
// must never stop the game (the saved id and the ship's log are conveniences, the server holds the truth).

/** The active session id: not secret, saved so a reload can resume (plan 4.2, criterion 3). */
export const SESSION_STORAGE_KEY = 'goldenFleeceSessionId';

/** The saved text, or null when nothing is saved or the storage cannot be read. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // A full or blocked storage: the game goes on, it just will not remember.
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to do: if it cannot be removed it cannot be read either.
  }
}
