// Helpers of useMove: reading the session again, keeping a move's answer, and deciding what a failure means.
import type { QueryClient } from '@tanstack/react-query';
import { ApiRequestError, HTTP_ERROR_CODE, NETWORK_ERROR_CODE } from '../api/errors';
import { sessionKey } from '../api/queryKeys';
import { getSession, sendMove, type Direction, type MoveResult } from '../api/sessionApi';
import type { GameState, SessionSnapshot } from '../api/types';
import { newIdempotencyKey } from './idempotencyKey';

const STALE_VERSION_STATUS = 412;
const SERVICE_UNAVAILABLE_STATUS = 503;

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

/** A 412 means another tab moved: show the live state. The rejected move is NOT replayed. Other errors change nothing. */
export async function recoverFromMoveError(client: QueryClient, sessionId: string, error: Error): Promise<void> {
  if (!(error instanceof ApiRequestError) || error.status !== STALE_VERSION_STATUS) {
    return;
  }
  try {
    await refetchSession(client, sessionId);
  } catch {
    // The 412 notice stays on screen; the next move meets another 412 and reads again. Never throw from here:
    // an error in this callback would hide the original one.
  }
}

/** True when the server may or may not have applied the move. Only then may Try again re-send the same key. */
export function isResultUnknown(error: Error): boolean {
  if (!(error instanceof ApiRequestError)) {
    return false;
  }
  return error.code === NETWORK_ERROR_CODE || error.code === HTTP_ERROR_CODE || error.status === SERVICE_UNAVAILABLE_STATUS;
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
