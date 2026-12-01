// What the browser does with an answer that is NOT encrypted (ADR 0019, amendment 2). The edge and the encryption layer
// send a few plain errors; anything else that arrives in plain could be forged by a man in the middle.
import { ApiRequestError, HTTP_ERROR_CODE, NETWORK_ERROR_CODE, NO_STATUS } from '../api/errors';
import { readJsonOrUndefined } from './handshake';

export const SECURE_SESSION_UNKNOWN_CODE = 'SECURE_SESSION_UNKNOWN';
const BAD_ANSWER_MESSAGE = 'The secure answer from the server could not be read.';
const UNREADABLE_ANSWER_MESSAGE = 'The answer could not be read, so the result is unknown.';
const TOO_LARGE_CODE = 'PAYLOAD_TOO_LARGE';
const TOO_LARGE_MESSAGE = 'The request was too large for the server, or it did not arrive encrypted.';
const PAYLOAD_TOO_LARGE_STATUS = 413;
const TOO_MANY_REQUESTS_STATUS = 429;
const FIRST_SUCCESS_STATUS = 200;
const LAST_SUCCESS_STATUS = 299;
const REQUEST_ID_HEADER = 'X-Request-Id';
// The only codes the encryption layer answers in plain, before it can decrypt anything.
const PLAIN_ENCRYPTION_CODES = ['ENCRYPTION_REQUIRED', SECURE_SESSION_UNKNOWN_CODE, 'DECRYPTION_FAILED'];

async function readCode(response: Response): Promise<unknown> {
  const body = (await readJsonOrUndefined(response.clone())) as { code?: unknown } | null | undefined;
  return body?.code;
}

/** The error for an answer that arrived but could not be decrypted. After a 2xx the move may have committed, so the result is unknown. */
export function unreadableAnswerError(response: Response): ApiRequestError {
  const requestId = response.headers.get(REQUEST_ID_HEADER);
  if (response.status >= FIRST_SUCCESS_STATUS && response.status <= LAST_SUCCESS_STATUS) {
    return new ApiRequestError(NO_STATUS, NETWORK_ERROR_CODE, UNREADABLE_ANSWER_MESSAGE, requestId, null);
  }
  return new ApiRequestError(response.status, HTTP_ERROR_CODE, BAD_ANSWER_MESSAGE, requestId, null);
}

/** Returns the plain answer when it is one the edge or the encryption layer really sends; throws for anything else. */
export async function acceptPlainAnswer(response: Response): Promise<Response> {
  const code = await readCode(response);
  if (response.status === PAYLOAD_TOO_LARGE_STATUS && typeof code !== 'string') {
    // A bare 413 from the edge (harbour) is not JSON: show it as too large.
    throw new ApiRequestError(response.status, TOO_LARGE_CODE, TOO_LARGE_MESSAGE, response.headers.get(REQUEST_ID_HEADER), null);
  }
  if (response.status === PAYLOAD_TOO_LARGE_STATUS || response.status === TOO_MANY_REQUESTS_STATUS) {
    return response;
  }
  if (typeof code === 'string' && PLAIN_ENCRYPTION_CODES.includes(code)) {
    return response;
  }
  // Any other plain answer (even a 200) is treated as tampering: trust no status, read no body, the result is unknown.
  throw new ApiRequestError(NO_STATUS, NETWORK_ERROR_CODE, UNREADABLE_ANSWER_MESSAGE, response.headers.get(REQUEST_ID_HEADER), null);
}
