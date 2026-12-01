// A hand-written fake of game-api at the fetch boundary: it does the secure handshake, decrypts every request,
// answers from a list, and encrypts the answer (ADR 0019). `requests` holds the PLAIN requests, so tests read like before.
import { fromBase64Url, toBase64Url } from '../../src/crypto/base64url';
import { HANDSHAKE_PATH } from '../../src/crypto/handshake';
import { SECURE_CONTENT_TYPE, SECURE_SESSION_HEADER, headerValue, headersToRecord } from '../../src/crypto/secureFetch';
import {
  decryptBody,
  deriveChannelKeys,
  deriveSharedSecret,
  encryptBody,
  exportPublicKey,
  makeClientKeyPair,
  newIv,
  requestAad,
  responseAad,
  type ChannelKeys,
} from '../../src/crypto/secureCrypto';

export interface FakeAnswer {
  status: number;
  body: string;
  headers?: Record<string, string>;
  /** Send the body as plain text, like an NGINX error page or a 413 from the middleware (not encrypted). */
  plain?: boolean;
}

export interface RecordedRequest {
  path: string;
  init: RequestInit;
}

export type FakeHandler = (path: string, init: RequestInit) => Promise<FakeAnswer | 'network-failure'> | FakeAnswer | 'network-failure';

export interface FakeApi {
  fetch: typeof fetch;
  /** The plain requests that reached the routes (handshakes are not listed). */
  requests: RecordedRequest[];
  /** How many handshakes the client made. */
  handshakes: () => number;
  /** Makes the server forget every secure session, like a game-api restart. */
  forgetSecureSessions: () => void;
}

const SALT_BYTES = 32;
const SESSION_ID_BYTES = 16;
const UNAUTHORIZED = 401;
const HEX_RADIX = 16;
const HEX_DIGITS = 2;

function randomHex(byteCount: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
  return Array.from(bytes, (byte) => byte.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')).join('');
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** The secure fake server: does the handshake, decrypts each request, asks `handle` for the plain answer, encrypts it. */
export function createSecureFake(handle: FakeHandler): Omit<FakeApi, 'requests'> {
  const sessions = new Map<string, ChannelKeys>();
  let handshakeCount = 0;

  const doHandshake = async (init: RequestInit): Promise<Response> => {
    handshakeCount += 1;
    const body = JSON.parse(String(init.body)) as { clientPublicKey: string };
    const serverPair = await makeClientKeyPair();
    const secret = await deriveSharedSecret(serverPair.privateKey, fromBase64Url(body.clientPublicKey));
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const id = randomHex(SESSION_ID_BYTES);
    sessions.set(id, await deriveChannelKeys(secret, salt, id));
    const serverPublicKey = toBase64Url(await exportPublicKey(serverPair.publicKey));
    return jsonResponse(200, { v: 1, secureSessionId: id, serverPublicKey, salt: toBase64Url(salt), expiresInSeconds: 1800 });
  };

  const answerRoute = async (path: string, init: RequestInit, keys: ChannelKeys): Promise<Response> => {
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = headersToRecord(init.headers);
    delete headers[SECURE_SESSION_HEADER];
    const aad = requestAad(method, path, headerValue(headers, 'If-Match'), headerValue(headers, 'Idempotency-Key'));
    const plainBody = method === 'GET' ? undefined : await decryptBody(keys.requestKey, JSON.parse(String(init.body)), aad);
    const plainInit: RequestInit = { ...init, headers, ...(plainBody === undefined ? {} : { body: plainBody }) };
    const answer = await handle(path, plainInit);
    if (answer === 'network-failure') {
      throw new TypeError('Failed to fetch');
    }
    if (answer.plain === true) {
      return new Response(answer.body, { status: answer.status, headers: answer.headers });
    }
    const envelope = await encryptBody(keys.responseKey, newIv(), responseAad(method, path), answer.body);
    const answerHeaders = { ...answer.headers, 'Content-Type': SECURE_CONTENT_TYPE };
    return new Response(JSON.stringify(envelope), { status: answer.status, headers: answerHeaders });
  };

  const fakeFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const path = String(input);
    if (path === HANDSHAKE_PATH) {
      return doHandshake(init);
    }
    const keys = sessions.get(headersToRecord(init.headers)[SECURE_SESSION_HEADER] ?? '');
    if (keys === undefined) {
      return jsonResponse(UNAUTHORIZED, { code: 'SECURE_SESSION_UNKNOWN', message: 'Unknown secure session.', requestId: 'fake-request' });
    }
    return answerRoute(path, init, keys);
  };

  return { fetch: fakeFetch as typeof fetch, handshakes: () => handshakeCount, forgetSecureSessions: () => sessions.clear() };
}

/** Picks the next listed answer for each plain request, and records the request. 'network-failure' makes fetch throw. */
function answerFromList(answers: (FakeAnswer | 'network-failure')[], requests: RecordedRequest[]): FakeHandler {
  return (path, init) => {
    requests.push({ path, init });
    return answers[requests.length - 1] ?? 'network-failure';
  };
}

/** The fake game-api for most tests: answers from a list; `requests` holds the PLAIN requests (handshakes are not listed). */
export function createFakeApi(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const requests: RecordedRequest[] = [];
  return { ...createSecureFake(answerFromList(answers, requests)), requests };
}

/** The old plain fake: no handshake, no encryption. Only for tests of request() itself, which is below the secure layer. */
export function createPlainFakeApi(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const requests: RecordedRequest[] = [];
  const handle = answerFromList(answers, requests);
  const plainFetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const answer = await handle(String(input), init);
    if (answer === 'network-failure') {
      throw new TypeError('Failed to fetch');
    }
    return new Response(answer.body, { status: answer.status, headers: answer.headers });
  };
  return { fetch: plainFetch as typeof fetch, requests, handshakes: () => 0, forgetSecureSessions: () => undefined };
}
