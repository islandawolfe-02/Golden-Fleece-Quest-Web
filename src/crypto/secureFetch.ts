// Wraps a fetch function so every call to a game route is encrypted both ways (ADR 0019). The rest of the app
// (request(), the API calls, the screens) never sees ciphertext: it sees the same plain Response as before.
import { ApiRequestError, HTTP_ERROR_CODE, NETWORK_ERROR_CODE, NO_STATUS } from '../api/errors';
import { handshake, readJsonOrUndefined, type FetchFunction, type SecureSession } from './handshake';
import { decryptBody, encryptBody, newIv } from './secureCrypto';

export const SECURE_SESSION_HEADER = 'X-Secure-Session';
export const SECURE_CONTENT_TYPE = 'application/vnd.gfq.secure+json';
export const SECURE_SESSION_UNKNOWN_CODE = 'SECURE_SESSION_UNKNOWN';
const BAD_ANSWER_MESSAGE = 'The secure answer from the server could not be read.';
const UNREADABLE_ANSWER_MESSAGE = 'The answer could not be read, so the result is unknown.';
const TOO_LARGE_CODE = 'PAYLOAD_TOO_LARGE';
const TOO_LARGE_MESSAGE = 'The request was too large for the server, or it did not arrive encrypted.';
const UNAUTHORIZED_STATUS = 401;
const PAYLOAD_TOO_LARGE_STATUS = 413;
const FIRST_SUCCESS_STATUS = 200;
const LAST_SUCCESS_STATUS = 299;
const REQUEST_ID_HEADER = 'X-Request-Id';
const EMPTY_BODY = '{}'; // a POST with no real body still encrypts something, so every ciphertext has the same shape

/** A plain record that keeps the caller's header names as written (a Headers object would lower-case them). */
export function headersToRecord(headers: HeadersInit | undefined): Record<string, string> {
  if (headers instanceof Headers || Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return { ...headers };
}

function pathOf(input: RequestInfo | URL): string {
  return String(input).split('?')[0] ?? '';
}

/** The same request, encrypted: the secure header, and for a POST the envelope as the body. A GET has no body to send. */
async function encryptRequest(session: SecureSession, path: string, init: RequestInit): Promise<RequestInit> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = headersToRecord(init.headers);
  headers[SECURE_SESSION_HEADER] = session.id;
  if (method === 'GET') {
    return { ...init, headers };
  }
  const plainText = typeof init.body === 'string' ? init.body : EMPTY_BODY;
  const envelope = await encryptBody(session.requestKey, newIv(), method, path, plainText);
  headers['Content-Type'] = SECURE_CONTENT_TYPE;
  return { ...init, headers, body: JSON.stringify(envelope) };
}

/** A plain 413 comes from the edge (harbour) or the middleware, which never encrypts it: show it as too large, do not try to decrypt. */
async function checkPlainTooLarge(response: Response): Promise<void> {
  if (response.status !== PAYLOAD_TOO_LARGE_STATUS) {
    return;
  }
  const body = (await readJsonOrUndefined(response.clone())) as { code?: unknown } | null | undefined;
  if (typeof body?.code !== 'string') {
    throw new ApiRequestError(response.status, TOO_LARGE_CODE, TOO_LARGE_MESSAGE, response.headers.get(REQUEST_ID_HEADER), null);
  }
}

/** The error for an answer that arrived but could not be decrypted. After a 2xx the move may have committed, so the result is unknown. */
function unreadableAnswerError(response: Response): ApiRequestError {
  const requestId = response.headers.get(REQUEST_ID_HEADER);
  if (response.status >= FIRST_SUCCESS_STATUS && response.status <= LAST_SUCCESS_STATUS) {
    return new ApiRequestError(NO_STATUS, NETWORK_ERROR_CODE, UNREADABLE_ANSWER_MESSAGE, requestId, null);
  }
  return new ApiRequestError(response.status, HTTP_ERROR_CODE, BAD_ANSWER_MESSAGE, requestId, null);
}

/** An encrypted answer becomes a plain Response again (same status and headers). Anything else is already a plain error. */
async function decryptResponse(session: SecureSession, path: string, method: string, response: Response): Promise<Response> {
  const contentType = response.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith(SECURE_CONTENT_TYPE)) {
    await checkPlainTooLarge(response);
    return response;
  }
  try {
    const envelope = await readJsonOrUndefined(response);
    const plainText = await decryptBody(session.responseKey, envelope, method.toUpperCase(), path);
    const headers = new Headers(response.headers);
    headers.set('Content-Type', 'application/json');
    return new Response(plainText, { status: response.status, statusText: response.statusText, headers });
  } catch {
    throw unreadableAnswerError(response);
  }
}

async function isSessionUnknown(response: Response): Promise<boolean> {
  if (response.status !== UNAUTHORIZED_STATUS) {
    return false;
  }
  const body = (await readJsonOrUndefined(response.clone())) as { code?: unknown } | null | undefined;
  return body?.code === SECURE_SESSION_UNKNOWN_CODE;
}

/** Builds the encrypting fetch. One secure session is kept (as a promise, so two early calls share one handshake). */
export function createSecureFetch(plainFetch: FetchFunction): FetchFunction {
  let sessionPromise: Promise<SecureSession> | null = null;

  const currentSession = (): Promise<SecureSession> => {
    if (sessionPromise === null) {
      const pending = handshake(plainFetch);
      sessionPromise = pending;
      // A failed handshake must not be cached: the next call tries again.
      pending.catch(() => {
        if (sessionPromise === pending) {
          sessionPromise = null;
        }
      });
    }
    return sessionPromise;
  };

  const sendOnce = async (
    input: RequestInfo | URL,
    init: RequestInit,
  ): Promise<{ response: Response; session: SecureSession; usedPromise: Promise<SecureSession> }> => {
    const usedPromise = currentSession();
    const session = await usedPromise;
    const secureInit = await encryptRequest(session, pathOf(input), init);
    return { response: await plainFetch(input, secureInit), session, usedPromise };
  };

  return async (input, init = {}) => {
    let sent = await sendOnce(input, init);
    if (await isSessionUnknown(sent.response)) {
      // The server forgot our keys (restart or idle timeout). The request was never processed, so the SAME one is resent once.
      // Only forget the session this request used: another call may already have made a fresh one.
      if (sessionPromise === sent.usedPromise) {
        sessionPromise = null;
      }
      sent = await sendOnce(input, init);
    }
    return decryptResponse(sent.session, pathOf(input), init.method ?? 'GET', sent.response);
  };
}

const channels = new WeakMap<FetchFunction, FetchFunction>();

/** The encrypting version of a fetch function; the same wrapper (and so the same secure session) every time. */
export function secureFetchFor(plainFetch: FetchFunction): FetchFunction {
  const known = channels.get(plainFetch);
  if (known !== undefined) {
    return known;
  }
  const created = createSecureFetch(plainFetch);
  channels.set(plainFetch, created);
  return created;
}

