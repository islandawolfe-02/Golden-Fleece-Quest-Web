// The game's API calls (api-endpoints.md). Each one returns what the server said; nothing here decides game rules.
import { secureFetchFor } from '../crypto/secureFetch';
import { request as plainRequest, type ApiResponse } from './client';
import { ApiRequestError, HTTP_ERROR_CODE, INVALID_BOARD_ID_CODE, INVALID_SESSION_ID_CODE, NO_STATUS } from './errors';
import { parseBoard, parseSessionEnvelope } from './parse';
import type { Board, HintAdvice, SessionSnapshot } from './types';

export type Direction = 'north' | 'east' | 'south' | 'west';

/** A move's answer: the new snapshot, and whether the server replayed an earlier answer for the same key. */
export interface MoveResult {
  snapshot: SessionSnapshot;
  replayed: boolean;
}

/** Every game route goes through the encrypting fetch (ADR 0019); request() above it is unchanged. */
function request(path: string, init: RequestInit, fetchFunction: typeof fetch = globalThis.fetch): Promise<ApiResponse> {
  return plainRequest(path, init, secureFetchFor(fetchFunction));
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const ETAG_HEADER = 'ETag';
const IF_MATCH_HEADER = 'If-Match';
const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
const REPLAYED_HEADER = 'Idempotent-Replayed';
// The teaching failure of the supplied package: the server saves, then fails (works only with TRAINING_FAILURES=1).
const TRAINING_FAILURE_HEADER = 'X-Training-Failure';
const TRAINING_FAILURE_VALUE = 'after-write';

type FetchFunction = typeof fetch;

// The backend's safe-id rule (LabHeaders.IsSafeId): 1 to 64 letters, digits, dot, underscore or dash.
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;
// "." and "..": allowed by the rule above, but a browser would read them as path steps and leave /api/sessions.
const DOT_SEGMENTS = ['.', '..'];
const INVALID_SESSION_ID_MESSAGE = 'That voyage id is not valid.';
const INVALID_BOARD_ID_MESSAGE = 'That board id is not valid.';

/** True for an id that can be put in a path: the backend's rule, and not a dot segment. */
export function isSafeId(id: string): boolean {
  return SAFE_ID.test(id) && !DOT_SEGMENTS.includes(id);
}

// The check is the protection (no id can add path parts); encodeURIComponent would not stop "..".
function checkSafeId(id: string, code: string, message: string): void {
  if (!isSafeId(id)) {
    throw new ApiRequestError(NO_STATUS, code, message, null, null);
  }
}

function sessionPath(sessionId: string): string {
  checkSafeId(sessionId, INVALID_SESSION_ID_CODE, INVALID_SESSION_ID_MESSAGE);
  return `/api/sessions/${sessionId}`;
}

/** GET /api/boards/{id}: a fixed board (the server serves only the reference board; random boards come inside a session). */
export async function getBoard(boardId: string, fetchFunction?: FetchFunction): Promise<Board> {
  checkSafeId(boardId, INVALID_BOARD_ID_CODE, INVALID_BOARD_ID_MESSAGE);
  const response = await request(`/api/boards/${boardId}`, { method: 'GET' }, fetchFunction);
  return parseBoard(response.body);
}

function toSnapshot(response: { body: unknown; headers: Headers }): SessionSnapshot {
  return { session: parseSessionEnvelope(response.body), etag: response.headers.get(ETAG_HEADER) };
}

/** POST /api/sessions: starts a new session on the named board. */
export async function startSession(boardId: string, fetchFunction?: FetchFunction): Promise<SessionSnapshot> {
  const init = { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ boardId }) };
  return toSnapshot(await request('/api/sessions', init, fetchFunction));
}

/** GET /api/sessions/{id}: the stored session and its ETag. */
export async function getSession(
  sessionId: string,
  fetchFunction?: FetchFunction,
  signal?: AbortSignal,
): Promise<SessionSnapshot> {
  // TanStack Query's signal lets it cancel a read nobody waits for any more.
  const init: RequestInit = { method: 'GET' };
  if (signal !== undefined) {
    init.signal = signal;
  }
  return toSnapshot(await request(sessionPath(sessionId), init, fetchFunction));
}

/** POST /api/sessions/{id}/actions: one move. The ETag is sent exactly as received (quotes kept). With no ETag known the header is left out on purpose: plan 3.3 allows it (an older backend), and the server then applies its supplied no-check behaviour. */
export async function sendMove(
  sessionId: string,
  direction: Direction,
  idempotencyKey: string,
  etag: string | null,
  failNext: boolean,
  fetchFunction?: FetchFunction,
): Promise<MoveResult> {
  const headers: Record<string, string> = { ...JSON_HEADERS, [IDEMPOTENCY_KEY_HEADER]: idempotencyKey };
  if (etag !== null) {
    headers[IF_MATCH_HEADER] = etag;
  }
  if (failNext) {
    headers[TRAINING_FAILURE_HEADER] = TRAINING_FAILURE_VALUE;
  }
  const init = { method: 'POST', headers, body: JSON.stringify({ type: 'move', direction }) };
  const response = await request(`${sessionPath(sessionId)}/actions`, init, fetchFunction);
  return { snapshot: toSnapshot(response), replayed: response.headers.get(REPLAYED_HEADER) === 'true' };
}

const REQUEST_ID_HEADER = 'X-Request-Id';
const BAD_HINT_MESSAGE = 'The hint answer was not in the expected shape.';

/** A malformed hint is an HTTP_ERROR (like any answer we do not understand), so the request id is kept for the notice. */
function toAdvice(response: ApiResponse): HintAdvice {
  const body = response.body;
  const candidate = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  if (typeof candidate['source'] !== 'string' || typeof candidate['requestId'] !== 'string') {
    const headerRequestId = response.headers.get(REQUEST_ID_HEADER);
    throw new ApiRequestError(response.status, HTTP_ERROR_CODE, BAD_HINT_MESSAGE, headerRequestId, null);
  }
  // hint stays unknown until the hint step (owner, 2026-11-29): it is shown, never used as game state.
  return { hint: candidate['hint'], source: candidate['source'], requestId: candidate['requestId'] };
}

/** POST /api/sessions/{id}/hint: advice from the server's own stored state. The body is ignored by the server. */
export async function askSeer(sessionId: string, fetchFunction?: FetchFunction): Promise<HintAdvice> {
  const init = { method: 'POST', headers: JSON_HEADERS, body: '{}' };
  const response = await request(`${sessionPath(sessionId)}/hint`, init, fetchFunction);
  return toAdvice(response);
}
