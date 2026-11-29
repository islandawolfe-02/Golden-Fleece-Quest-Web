// The words the player reads for each error (plan 3.4). One place, so the wording can change without touching the
// logic. The code and the request id are added by ErrorNotice, so this file only holds the sentence.
import { HTTP_ERROR_CODE, type ApiRequestError } from '../api/errors';

/** Used when the server sends 429 or 503 without a usable Retry-After (plan 3.4). */
export const DEFAULT_RETRY_WAIT_SECONDS = 2;
/** The longest we ever lock the controls, even if the server asks for more: a player should not be stuck for minutes. */
export const MAXIMUM_RETRY_WAIT_SECONDS = 30;

/** The shortest lock, even for "Retry-After: 0". */
export const MINIMUM_RETRY_WAIT_SECONDS = 1;

const TOO_MANY_REQUESTS_STATUS = 429;
const UNKNOWN_FAILURE_SENTENCE = 'Something unexpected happened.';
const ONE_SECOND = 1;
const APP_BUG_SENTENCE = 'Something went wrong in the app. Please sail again.';

// Errors that mean the app itself sent a bad request: one key per click, so these should never happen.
const APP_BUG_CODES = ['IDEMPOTENCY_KEY_REUSED', 'INVALID_REQUEST', 'PAYLOAD_TOO_LARGE'];

// Errors whose sentence is the same every time.
const FIXED_SENTENCES: Record<string, string> = {
  ILLEGAL_ACTION: 'That way is blocked.',
  GAME_COMPLETE: 'This voyage is over. Sail again.',
  STALE_VERSION: 'This voyage changed in another tab. Reload it to continue.',
  NOT_FOUND: 'No voyage with that id.',
  SAVE_FAILED: 'The voyage could not be saved. Your position is unchanged.',
  INTERNAL_ERROR: 'The harbour is in trouble. Nothing was changed.',
  HINT_UNAVAILABLE: 'The seer cannot be reached. Your voyage is unaffected.',
  NETWORK_ERROR: 'No answer from the harbour. Not sure the move was saved.',
  INVALID_SESSION_ID: 'That is not a voyage id.',
  INVALID_BOARD_ID: 'That is not a board id.',
};

/** True when the error is the rate limit (429) or the store being down (503): the player must wait, then try again. */
function isWaitError(error: ApiRequestError): boolean {
  return error.status === TOO_MANY_REQUESTS_STATUS || error.code === 'TOO_MANY_REQUESTS' || error.code === 'STORE_UNAVAILABLE';
}

/** True when the error is a bug of ours (a bad request): the notice says so and the console gets the details. */
export function isAppBug(error: ApiRequestError): boolean {
  return APP_BUG_CODES.includes(error.code);
}

/** What the server asked for, or the default when it sent no usable Retry-After. */
function askedWaitSeconds(error: ApiRequestError): number {
  return error.retryAfterSeconds ?? DEFAULT_RETRY_WAIT_SECONDS;
}

/** How many seconds to lock the compass and the seer, or null when this error needs no wait. */
export function retryWaitSeconds(error: ApiRequestError | null): number | null {
  if (error === null || !isWaitError(error)) {
    return null;
  }
  // At least one second: "Retry-After: 0" must not mean "click again at once", or a busy server gets hammered.
  return Math.max(MINIMUM_RETRY_WAIT_SECONDS, Math.min(askedWaitSeconds(error), MAXIMUM_RETRY_WAIT_SECONDS));
}

function waitSentence(error: ApiRequestError, seconds: number): string {
  const unit = seconds === ONE_SECOND ? 'second' : 'seconds';
  const start = error.code === 'STORE_UNAVAILABLE' ? 'The harbour records are unavailable.' : 'The seas are busy.';
  // The lock stops at the cap, but the server asked for longer: say so instead of promising a shorter wait.
  const orMore = askedWaitSeconds(error) > MAXIMUM_RETRY_WAIT_SECONDS ? ' or more' : '';
  return `${start} Try again in ${seconds} ${unit}${orMore}.`;
}

/** The server's own words for a code we have no sentence for. The status is never printed when there was no answer (0). */
function unknownSentence(error: ApiRequestError): string {
  // HTTP_ERROR's message is our own fixed line about a page we could not read; the status says more.
  if (error.message !== '' && error.code !== HTTP_ERROR_CODE) {
    return error.message;
  }
  return error.status > 0 ? `Unexpected reply (HTTP ${error.status}).` : UNKNOWN_FAILURE_SENTENCE;
}

/** The themed sentence for an error. An unknown code shows the server's own message. */
export function describeError(error: ApiRequestError): string {
  const seconds = retryWaitSeconds(error);
  if (seconds !== null) {
    return waitSentence(error, seconds);
  }
  if (isAppBug(error)) {
    return APP_BUG_SENTENCE;
  }
  return FIXED_SENTENCES[error.code] ?? unknownSentence(error);
}

/** The sentence, then the code and the request id as plain text (criterion 5: the id on screen starts the trace). */
export function describeNotice(error: ApiRequestError): string {
  const requestText = error.requestId === null ? '' : `, request ${error.requestId}`;
  return `${describeError(error)} ${error.code}${requestText}`;
}
