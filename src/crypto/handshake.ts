// The handshake (ADR 0019): send our public key, derive both AES keys from the server's answer.
import { ApiRequestError } from '../api/errors';
import { fromBase64Url, toBase64Url } from './base64url';
import {
  PROTOCOL_VERSION,
  deriveChannelKeys,
  deriveSharedSecret,
  exportPublicKey,
  makeClientKeyPair,
  type ChannelKeys,
} from './secureCrypto';

export const HANDSHAKE_PATH = '/api/secure/handshake';
export const HANDSHAKE_FAILED_CODE = 'SECURE_HANDSHAKE_FAILED';
const HANDSHAKE_FAILED_MESSAGE = 'The secure connection to the server could not be set up.';
const REQUEST_ID_HEADER = 'X-Request-Id';

export type FetchFunction = typeof fetch;

export interface SecureSession extends ChannelKeys {
  id: string;
}

interface HandshakeAnswer {
  secureSessionId: string;
  serverPublicKey: string;
  salt: string;
}

function isHandshakeAnswer(body: unknown): body is HandshakeAnswer {
  const candidate = body as Partial<HandshakeAnswer> | null;
  return (
    typeof candidate?.secureSessionId === 'string' &&
    typeof candidate.serverPublicKey === 'string' &&
    typeof candidate.salt === 'string'
  );
}

export async function readJsonOrUndefined(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text());
  } catch {
    return undefined;
  }
}

/** A failed handshake keeps the server's code, message and request id when it sent them; otherwise it is a clear local error. */
function handshakeError(response: Response, body: unknown): ApiRequestError {
  const candidate = body as { code?: unknown; message?: unknown; requestId?: unknown } | null;
  const requestId = typeof candidate?.requestId === 'string' ? candidate.requestId : response.headers.get(REQUEST_ID_HEADER);
  if (typeof candidate?.code === 'string' && typeof candidate.message === 'string') {
    return new ApiRequestError(response.status, candidate.code, candidate.message, requestId, null);
  }
  return new ApiRequestError(response.status, HANDSHAKE_FAILED_CODE, HANDSHAKE_FAILED_MESSAGE, requestId, null);
}

/** One handshake: send our public key, derive both AES keys from the answer. The private key never leaves this function. */
export async function handshake(plainFetch: FetchFunction): Promise<SecureSession> {
  const pair = await makeClientKeyPair();
  const clientPublicKey = toBase64Url(await exportPublicKey(pair.publicKey));
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ v: PROTOCOL_VERSION, clientPublicKey }),
  };
  const response = await plainFetch(HANDSHAKE_PATH, init);
  const body = await readJsonOrUndefined(response);
  if (!response.ok || !isHandshakeAnswer(body)) {
    throw handshakeError(response, body);
  }
  try {
    const secret = await deriveSharedSecret(pair.privateKey, fromBase64Url(body.serverPublicKey));
    const keys = await deriveChannelKeys(secret, fromBase64Url(body.salt), body.secureSessionId);
    return { id: body.secureSessionId, ...keys };
  } catch {
    throw new ApiRequestError(response.status, HANDSHAKE_FAILED_CODE, HANDSHAKE_FAILED_MESSAGE, null, null);
  }
}
