// The handshake (ADR 0019): send our public key, derive both AES keys from the server's answer.
import { ApiRequestError, NO_STATUS } from '../api/errors';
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
const NEEDS_HTTPS_MESSAGE = 'The secure channel needs HTTPS (or localhost) and a current browser.';
const REQUEST_ID_HEADER = 'X-Request-Id';
const SECURE_SESSION_ID_PATTERN = /^[0-9a-f]{32}$/; // 16 random bytes as hex (ADR 0019)
const UNCOMPRESSED_PUBLIC_KEY_BYTES = 65; // P-256: 0x04 plus two 32-byte coordinates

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

function failedError(status: number, message: string = HANDSHAKE_FAILED_MESSAGE): ApiRequestError {
  return new ApiRequestError(status, HANDSHAKE_FAILED_CODE, message, null, null);
}

/** The server's answer must look right before any of it is used: a 32-hex session id and a 65-byte public key. */
function answerLooksValid(answer: HandshakeAnswer): boolean {
  if (!SECURE_SESSION_ID_PATTERN.test(answer.secureSessionId)) {
    return false;
  }
  try {
    return fromBase64Url(answer.serverPublicKey).length === UNCOMPRESSED_PUBLIC_KEY_BYTES;
  } catch {
    return false;
  }
}

/** The client key pair and its public key text. Any failure here (no WebCrypto, an old browser) is a clear handshake error. */
async function makeClientKey(): Promise<{ privateKey: CryptoKey; clientPublicKey: string }> {
  if (globalThis.crypto?.subtle === undefined) {
    // Browsers only offer WebCrypto on HTTPS or localhost, so plain HTTP to a LAN address lands here.
    throw failedError(NO_STATUS, NEEDS_HTTPS_MESSAGE);
  }
  try {
    const pair = await makeClientKeyPair();
    return { privateKey: pair.privateKey, clientPublicKey: toBase64Url(await exportPublicKey(pair.publicKey)) };
  } catch {
    throw failedError(NO_STATUS, NEEDS_HTTPS_MESSAGE);
  }
}

/** One handshake: send our public key, derive both AES keys from the answer. The private key never leaves this function. */
export async function handshake(plainFetch: FetchFunction): Promise<SecureSession> {
  const { privateKey, clientPublicKey } = await makeClientKey();
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ v: PROTOCOL_VERSION, clientPublicKey }),
  };
  const response = await plainFetch(HANDSHAKE_PATH, init);
  const body = await readJsonOrUndefined(response);
  if (!response.ok || !isHandshakeAnswer(body) || !answerLooksValid(body)) {
    throw handshakeError(response, body);
  }
  try {
    const secret = await deriveSharedSecret(privateKey, fromBase64Url(body.serverPublicKey));
    const keys = await deriveChannelKeys(secret, fromBase64Url(body.salt), body.secureSessionId);
    return { id: body.secureSessionId, ...keys };
  } catch {
    throw failedError(response.status);
  }
}
