// The ship's log (plan 3.5): display history of the moves made in this browser, saved per session id in localStorage.
// It is never read as game state. The server decides every move; the log only repeats what the server answered.
import type { ApiRequestError } from '../api/errors';
import type { SessionEnvelope } from '../api/types';
import { describeError } from '../copy/messages';
import { describeMove } from './announce';
import type { MoveRequest } from './moveSupport';
import { readStored, removeStored, writeStored } from './storage';

/** One saved key per session id, so a different session never sees another's log. */
const SHIP_LOG_KEY_PREFIX = 'golden-fleece.shipLog.';

/**
 * The newest 50 entries are kept. A 7 by 7 board allows far fewer moves than that, and a cap keeps the saved value
 * small and far below the browser's storage limit.
 */
export const MAXIMUM_LOG_ENTRIES = 50;

/** The server's own status for a refused move: 409 means a game rule said no (ILLEGAL_ACTION, GAME_COMPLETE). */
const RULE_REFUSAL_STATUS = 409;

export interface ShipLogEntry {
  /** Days used so far: board.initialMoves minus movesRemaining. Display arithmetic, not a rule. */
  day: number;
  direction: string;
  /** The same words as the polite status line (accepted) or the error sentence (rejected). */
  text: string;
  /** Only for a rejection: the id that starts the trace in the logs (criterion 5). */
  requestId: string | null;
}

export function shipLogKey(sessionId: string): string {
  return `${SHIP_LOG_KEY_PREFIX}${sessionId}`;
}

function isEntry(value: unknown): value is ShipLogEntry {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const entry = value as Record<string, unknown>;
  const hasRequestId = entry.requestId === null || typeof entry.requestId === 'string';
  return typeof entry.day === 'number' && typeof entry.direction === 'string' && typeof entry.text === 'string' && hasRequestId;
}

/** The saved log for a session. Anything unreadable, or not a list of entries, gives an empty log. */
export function loadShipLog(sessionId: string): ShipLogEntry[] {
  const saved = readStored(shipLogKey(sessionId));
  if (saved === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.every(isEntry) ? parsed.slice(-MAXIMUM_LOG_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function saveShipLog(sessionId: string, entries: ShipLogEntry[]): void {
  writeStored(shipLogKey(sessionId), JSON.stringify(entries));
}

/** Called when New game starts: the old session's saved log goes (the server still holds the old session). */
export function forgetShipLog(sessionId: string): void {
  removeStored(shipLogKey(sessionId));
}

/** Adds one entry and drops the oldest ones beyond the cap. */
export function appendCapped(entries: ShipLogEntry[], entry: ShipLogEntry): ShipLogEntry[] {
  return [...entries, entry].slice(-MAXIMUM_LOG_ENTRIES);
}

/** The day the voyage is at: provisions used so far. */
export function dayOf(session: SessionEnvelope): number {
  return session.board.initialMoves - session.state.movesRemaining;
}

/** The entry for a move the server accepted (the caller skips a replay: it was logged the first time). */
export function acceptedEntry(request: MoveRequest, session: SessionEnvelope): ShipLogEntry {
  return {
    day: dayOf(session),
    direction: request.direction,
    text: describeMove(request.direction, request.before, session.state),
    requestId: null,
  };
}

/** The entry for a move the game rules refused, or null for any other failure (those are not moves). `session` is the confirmed one. */
export function rejectedEntry(request: MoveRequest, error: ApiRequestError, session: SessionEnvelope | null): ShipLogEntry | null {
  if (error.status !== RULE_REFUSAL_STATUS || session === null) {
    return null;
  }
  return { day: dayOf(session), direction: request.direction, text: describeError(error), requestId: error.requestId };
}
