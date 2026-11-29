// The one place that calls fetch. Every failure leaves here as an ApiRequestError the UI can show.
import { ApiRequestError, HTTP_ERROR_CODE, NETWORK_ERROR_CODE, NO_STATUS, parseRetryAfterSeconds } from './errors';

const REQUEST_ID_HEADER = 'X-Request-Id';
const RETRY_AFTER_HEADER = 'Retry-After';
const NETWORK_ERROR_MESSAGE = 'The server could not be reached. The result of your last action is unknown.';
// The name a browser gives the error of a cancelled fetch.
const ABORT_ERROR_NAME = 'AbortError';
const HTTP_ERROR_MESSAGE = 'The server sent an answer the game does not understand.';

export interface ApiResponse {
  status: number;
  headers: Headers;
  body: unknown;
}

/** The server's error shape: { code, message, requestId? }. requestId is read separately because it may be absent. */
interface ErrorBody {
  code: string;
  message: string;
  requestId?: unknown;
}

/** Reads the body as JSON, or returns undefined when it is not JSON (an HTML error page, an empty body). */
async function readJsonBody(response: Response): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    return rethrowAbortOrNetworkError(error);
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const candidate = body as Partial<ErrorBody>;
  return typeof candidate.code === 'string' && typeof candidate.message === 'string';
}

/** Builds the error for a bad answer. The body's code, message and requestId win over the header. */
function toApiError(response: Response, body: unknown): ApiRequestError {
  const headerRequestId = response.headers.get(REQUEST_ID_HEADER);
  const retryAfter = parseRetryAfterSeconds(response.headers.get(RETRY_AFTER_HEADER));
  if (!isErrorBody(body)) {
    return new ApiRequestError(response.status, HTTP_ERROR_CODE, HTTP_ERROR_MESSAGE, headerRequestId, retryAfter);
  }
  const requestId = typeof body.requestId === 'string' ? body.requestId : headerRequestId;
  return new ApiRequestError(response.status, body.code, body.message, requestId, retryAfter);
}

/** True for the error of a cancelled fetch. By name, not instanceof: the real fetch, jsdom and undici each have their own DOMException class. */
function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === ABORT_ERROR_NAME;
}

/** A cancelled request (AbortError) is the caller's own doing, so it passes through; anything else is a lost answer. */
function rethrowAbortOrNetworkError(error: unknown): never {
  if (isAbortError(error)) {
    throw error;
  }
  // No usable answer: for a move the outcome is unknown, so the UI must not guess.
  throw new ApiRequestError(NO_STATUS, NETWORK_ERROR_CODE, NETWORK_ERROR_MESSAGE, null, null);
}

/** Sends one request. Returns status, headers and parsed JSON on success; throws ApiRequestError otherwise. */
export async function request(
  path: string,
  init: RequestInit = {},
  fetchFunction: typeof fetch = globalThis.fetch,
): Promise<ApiResponse> {
  let response: Response;
  try {
    response = await fetchFunction(path, init);
  } catch (error) {
    rethrowAbortOrNetworkError(error);
  }
  const body = await readJsonBody(response);
  // A 2xx answer that is not JSON is as unusable as an error page, so it is an HTTP_ERROR too.
  if (!response.ok || body === undefined) {
    throw toApiError(response, body);
  }
  return { status: response.status, headers: response.headers, body };
}
