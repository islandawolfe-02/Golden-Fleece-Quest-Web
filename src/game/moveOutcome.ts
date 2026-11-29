// What a finished move does: keep the answer, say it, log it, and tell the page about a win or a lost session.
import type { QueryClient } from '@tanstack/react-query';
import type { MutableRefObject } from 'react';
import { ApiRequestError } from '../api/errors';
import type { MoveResult } from '../api/sessionApi';
import { isAppBug } from '../copy/messages';
import type { BumpCue } from '../motion/bump';
import { describeMove } from './announce';
import type { Tracking } from './moveSender';
import { acceptedEntry, type ShipLogEntry } from './shipLog';
import {
  bumpFor,
  isResultUnknown,
  isWinningMove,
  keepMoveResult,
  recoverFromMoveError,
  rejectionEntryFor,
  reportAppBug,
  type MoveRequest,
} from './moveSupport';

/** What a move tells the rest of the page. The default tells nobody (tests of the hook alone). */
export interface MoveListeners {
  /** Called once when a move accepted on this page takes the voyage to won. */
  onWon: () => void;
  /** Called with the log line of an accepted move or of a move the game rules refused. */
  onLog: (entry: ShipLogEntry) => void;
  /** Called when the server says the session does not exist (NOT_FOUND on a move): the saved id is useless. */
  onSessionGone: () => void;
}

/** What a move changes on screen. */
export interface MoveOutcomeSetters {
  setRefreshFailed: (failed: boolean) => void;
  setAnnouncement: (text: string) => void;
  setBump: (cue: BumpCue | null) => void;
}

/** Everything a finished move needs to know. */
export interface MoveOutcomeContext {
  client: QueryClient;
  sessionId: string;
  tracking: MutableRefObject<Tracking>;
  setters: MoveOutcomeSetters;
  listeners: MoveListeners;
  /** The Idempotency-Keys this page has already written to the log. */
  loggedKeys: MutableRefObject<Set<string>>;
}

// The server does not know this session (plan 3.4): a move on it also forgets the saved id.
const SESSION_GONE_CODE = 'NOT_FOUND';

/**
 * A fresh answer is always logged. A replay is logged only when this page has not logged its key yet: that is a move
 * whose first answer was lost, so Try again is the first time the page hears it was accepted.
 */
export function shouldLogMove(loggedKeys: ReadonlySet<string>, key: string, replayed: boolean): boolean {
  return !replayed || !loggedKeys.has(key);
}

function logOnce(context: MoveOutcomeContext, key: string, entry: ShipLogEntry): void {
  context.loggedKeys.current.add(key);
  context.listeners.onLog(entry);
}

/** An accepted move (or the replay of one). */
export async function handleMoveSuccess(context: MoveOutcomeContext, result: MoveResult, request: MoveRequest): Promise<void> {
  const { client, sessionId, tracking, setters, listeners } = context;
  tracking.current.lastRequest = null; // an accepted move is never re-sent
  setters.setAnnouncement(describeMove(request.direction, request.before, result.snapshot.session.state));
  if (shouldLogMove(context.loggedKeys.current, request.key, result.replayed)) {
    logOnce(context, request.key, acceptedEntry(request, result.snapshot.session));
  }
  if (isWinningMove(request.before, result.snapshot.session.state)) {
    listeners.onWon();
  }
  setters.setRefreshFailed(!(await keepMoveResult(client, sessionId, result)));
}

/** A failed move: nudge, log a rule refusal, report our own bugs, forget a session the server lost, and re-read if needed. */
export async function handleMoveError(context: MoveOutcomeContext, error: Error, request: MoveRequest): Promise<void> {
  const { client, sessionId, tracking, setters, listeners } = context;
  setters.setBump(bumpFor(client, sessionId, request, error));
  const entry = rejectionEntryFor(client, sessionId, request, error);
  if (entry !== null) {
    logOnce(context, request.key, entry);
  }
  if (error instanceof ApiRequestError && isAppBug(error)) {
    reportAppBug(error);
  }
  if (error instanceof ApiRequestError && error.code === SESSION_GONE_CODE) {
    listeners.onSessionGone();
  }
  if (!isResultUnknown(error)) {
    tracking.current.lastRequest = null; // a definite answer: the next click is a new move with a new key
  }
  await recoverFromMoveError(client, sessionId, error);
}
