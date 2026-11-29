// Helpers of useMove: reading the session again, keeping a move's answer, and deciding what a failure means.
import type { QueryClient } from '@tanstack/react-query';
import { ApiRequestError, HTTP_ERROR_CODE, NETWORK_ERROR_CODE, SERVICE_UNAVAILABLE_STATUS } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, sendMove, type Direction, type MoveResult } from '../api/sessionApi';
import type { GameState, SessionSnapshot } from '../api/types';
import { bumpCueOf, isRockAhead, type BumpCue } from '../motion/bump';
import { newIdempotencyKey } from './idempotencyKey';
import { rejectedEntry, type ShipLogEntry } from './shipLog';

const SAVE_FAILED_CODE = 'SAVE_FAILED';
// After these the stored state may differ from the screen (or must be confirmed), so the session is read again.
// STALE_VERSION: another tab moved. GAME_COMPLETE: the voyage ended. SAVE_FAILED and INTERNAL_ERROR: confirm what is stored.
const REFETCH_CODES = ['STALE_VERSION', 'GAME_COMPLETE', SAVE_FAILED_CODE, 'INTERNAL_ERROR'];

export interface MoveRequest {
  direction: Direction;
  key: string;
  failNext: boolean;
  /** The ETag this click sends. Kept so Try again sends the same one; filled in at send time when none was cached. */
  etag: string | null;
  /** The confirmed state when the click started: the announcement compares against it, not against a later cache. */
  before: GameState | null;
}

export function latestEtag(client: QueryClient, sessionId: string): string | null {
  return client.getQueryData<SessionSnapshot>(sessionKey(sessionId))?.etag ?? null;
}

/** Reads the session again from the server (works whether or not a screen is watching it). */
export function refetchSession(client: QueryClient, sessionId: string): Promise<SessionSnapshot> {
  return client.fetchQuery({
    queryKey: sessionKey(sessionId),
    queryFn: ({ signal }) => getSession(sessionId, undefined, signal),
    staleTime: 0,
    // No automatic retry: the callers handle a failed read themselves (a notice), and a retry would hold busy for a second.
    retry: false,
  });
}

/** Sends the move. With no ETag cached the live one is read first: a move is never sent unguarded (ADR-0007). */
export async function sendGuardedMove(client: QueryClient, sessionId: string, request: MoveRequest): Promise<MoveResult> {
  if (request.etag === null) {
    request.etag = (await refetchSession(client, sessionId)).etag;
  }
  return sendMove(sessionId, request.direction, request.key, request.etag, request.failNext);
}

/**
 * The response is the truth: it replaces the cache entry. A replayed response carries an old ETag and an old
 * snapshot, so it is never written: the live session is read instead. Returns false when that read failed.
 */
export async function keepMoveResult(client: QueryClient, sessionId: string, result: MoveResult): Promise<boolean> {
  if (!result.replayed) {
    client.setQueryData(sessionKey(sessionId), result.snapshot);
    return true;
  }
  try {
    await refetchSession(client, sessionId);
    return true;
  } catch {
    // The move was accepted, so it stays accepted. Show what the replay says, without its ETag, so that the
    // next move reads the live ETag first.
    client.setQueryData(sessionKey(sessionId), { session: result.snapshot.session, etag: null });
    return false;
  }
}

/** Reads the live state after the errors in REFETCH_CODES. A rejected move is NOT replayed. Other errors change nothing. */
export async function recoverFromMoveError(client: QueryClient, sessionId: string, error: Error): Promise<void> {
  if (!(error instanceof ApiRequestError) || !REFETCH_CODES.includes(error.code)) {
    return;
  }
  try {
    await refetchSession(client, sessionId);
  } catch {
    // The original notice stays on screen; the next move reads again. Never throw from here: an error in this
    // callback would hide the original one.
  }
}

/**
 * True when the server may or may not have applied the move (or a failed save may be tried again): only then may Try
 * again re-send the same key.
 */
export function isResultUnknown(error: Error): boolean {
  if (!(error instanceof ApiRequestError)) {
    return false;
  }
  const isUnknown = error.code === NETWORK_ERROR_CODE || error.code === HTTP_ERROR_CODE;
  return isUnknown || error.code === SAVE_FAILED_CODE || error.status === SERVICE_UNAVAILABLE_STATUS;
}

/** Writes a bug of ours to the console with the code and request id, so it can be traced (plan 3.4). */
export function reportAppBug(error: ApiRequestError): void {
  // eslint-disable-next-line no-console -- the one place the app logs: a bug of ours must be findable by request id
  console.error('App bug: the server refused our request.', error.code, error.requestId);
}

/** One click's request: its own Idempotency-Key, the latest ETag, and the state the click started from. */
export function newMoveRequest(client: QueryClient, sessionId: string, direction: Direction, failNext: boolean): MoveRequest {
  return {
    direction,
    key: newIdempotencyKey(),
    failNext,
    etag: latestEtag(client, sessionId),
    before: confirmedState(client, sessionId),
  };
}

/** The confirmed state in the cache right now (null before a voyage). Read when a click starts. */
export function confirmedState(client: QueryClient, sessionId: string): GameState | null {
  return client.getQueryData<SessionSnapshot>(sessionKey(sessionId))?.session.state ?? null;
}

/**
 * The request Try again sends: the same key, direction and If-Match, so the server can replay it. The training-failure
 * flag is not sent again: a failed save stored nothing and no key (ADR-0007), so the retry is a fresh attempt.
 * `before` is the state confirmed now, so the announcement compares against what the screen shows at the retry.
 */
export function retryOf(last: MoveRequest, confirmedNow: GameState | null): MoveRequest {
  return { ...last, failNext: false, before: confirmedNow };
}

const WON_STATUS = 'won';
const PLAYING_STATUS = 'playing';

/** True when the server's answer to THIS click took the voyage from playing to won (the only moment to celebrate). */
export function isWinningMove(before: GameState | null, after: GameState): boolean {
  return before !== null && before.status === PLAYING_STATUS && after.status === WON_STATUS;
}

/** The ship's cue for a failed move: a nudge only when the failure was ILLEGAL_ACTION with a rock ahead (no bump at an edge). */
export function bumpFor(client: QueryClient, sessionId: string, request: MoveRequest, error: Error): BumpCue | null {
  const board = client.getQueryData<SessionSnapshot>(sessionKey(sessionId))?.session.board ?? null;
  return bumpCueOf(error, request.direction, request.key, isRockAhead(board, request.before?.position ?? null, request.direction));
}

/** The log line for a move the game rules refused (a rejection of any other kind is not logged). */
export function rejectionEntryFor(client: QueryClient, sessionId: string, request: MoveRequest, error: Error): ShipLogEntry | null {
  const session = client.getQueryData<SessionSnapshot>(sessionKey(sessionId))?.session ?? null;
  return error instanceof ApiRequestError ? rejectedEntry(request, error, session) : null;
}
