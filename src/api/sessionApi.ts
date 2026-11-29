// The game's API calls (api-endpoints.md). Each one returns what the server said; nothing here decides game rules.
import { request } from './client';
import { parseSessionEnvelope } from './parse';
import type { HintAdvice, SessionSnapshot } from './types';

export type Direction = 'north' | 'east' | 'south' | 'west';

/** A move's answer: the new snapshot, and whether the server replayed an earlier answer for the same key. */
export interface MoveResult {
  snapshot: SessionSnapshot;
  replayed: boolean;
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

function sessionPath(sessionId: string): string {
  // encodeURIComponent: an id typed into Load session can never add path parts.
  return `/api/sessions/${encodeURIComponent(sessionId)}`;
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
export async function getSession(sessionId: string, fetchFunction?: FetchFunction): Promise<SessionSnapshot> {
  return toSnapshot(await request(sessionPath(sessionId), { method: 'GET' }, fetchFunction));
}

/** POST /api/sessions/{id}/actions: one move. The ETag is sent exactly as received (quotes kept), or left out if unknown. */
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

function toAdvice(body: unknown): HintAdvice {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Unexpected hint response: the body must be an object');
  }
  const candidate = body as Record<string, unknown>;
  if (typeof candidate['source'] !== 'string' || typeof candidate['requestId'] !== 'string') {
    throw new Error('Unexpected hint response: "source" and "requestId" must be text');
  }
  // hint stays unknown until the hint step (owner, 2026-11-29): it is shown, never used as game state.
  return { hint: candidate['hint'], source: candidate['source'], requestId: candidate['requestId'] };
}

/** POST /api/sessions/{id}/hint: advice from the server's own stored state. The body is ignored by the server. */
export async function askSeer(sessionId: string, fetchFunction?: FetchFunction): Promise<HintAdvice> {
  const init = { method: 'POST', headers: JSON_HEADERS, body: '{}' };
  const response = await request(`${sessionPath(sessionId)}/hint`, init, fetchFunction);
  return toAdvice(response.body);
}
