// The one error type the whole UI shows. The server's error body is { code, message, requestId } (api-endpoints.md).

/** Code used when fetch itself failed: no answer came back, so a move's outcome is unknown. */
export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
/** Code used when the answer was not our JSON error shape (for example an NGINX error page). */
export const HTTP_ERROR_CODE = 'HTTP_ERROR';
/** Status stored when there was no HTTP answer at all. */
export const NO_STATUS = 0;
/** HTTP status for a store that is briefly down (503 STORE_UNAVAILABLE): such calls may be tried again. */
export const SERVICE_UNAVAILABLE_STATUS = 503;

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId: string | null,
    retryAfterSeconds: number | null,
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Reads a Retry-After header as whole seconds. A missing value or a date gives null (the caller uses a default wait). */
export function parseRetryAfterSeconds(headerValue: string | null): number | null {
  if (headerValue === null) {
    return null;
  }
  const trimmed = headerValue.trim();
  const wholeSecondsOnly = /^\d+$/;
  if (!wholeSecondsOnly.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

/** Code used when a session id fails the safe-id rule, so no request is made (api-endpoints.md: letters, digits, . _ -). */
export const INVALID_SESSION_ID_CODE = 'INVALID_SESSION_ID';
/** The same for a board id (GET /api/boards/{id}). */
export const INVALID_BOARD_ID_CODE = 'INVALID_BOARD_ID';

const UNKNOWN_FAILURE_MESSAGE = 'The server sent an answer the game does not understand.';
// The name a browser gives the error of a cancelled fetch.
const ABORT_ERROR_NAME = 'AbortError';

/** True for the error of a cancelled fetch. By name, not instanceof: the real fetch, jsdom and undici each have their own DOMException class. */
export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === ABORT_ERROR_NAME;
}

/** Gives the UI one error type: an ApiRequestError stays as it is; anything else (a parse failure) becomes HTTP_ERROR. A cancelled request is our own doing, so it is no error. */
export function asApiRequestError(error: unknown): ApiRequestError | null {
  if (error === null || error === undefined || isAbortError(error)) {
    return null;
  }
  if (error instanceof ApiRequestError) {
    return error;
  }
  return new ApiRequestError(NO_STATUS, HTTP_ERROR_CODE, UNKNOWN_FAILURE_MESSAGE, null, null);
}
