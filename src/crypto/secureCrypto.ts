// The pure half of the secure channel (ADR 0019, wire contract v1): key agreement, key derivation, encrypt, decrypt.
// No network, and no randomness except newIv(), so the known-answer test is exact.
import { fromBase64Url, toBase64Url, type Bytes } from './base64url';

export const PROTOCOL_VERSION = 1;
const CURVE = 'P-256';
const SHARED_SECRET_BITS = 256; // the raw X coordinate, 32 bytes
const AES_KEY_BITS = 256;
const TAG_BITS = 128; // 16-byte tag, appended to the ciphertext by Web Crypto
const IV_BYTES = 12;
const AAD_PREFIX = 'GFQ1';
// Why two labels: each direction gets its own key, so a request can never be replayed as a response.
const INFO_PREFIX = 'golden-fleece-quest/secure-channel/v1|';

export interface ChannelKeys {
  requestKey: CryptoKey;
  responseKey: CryptoKey;
}

export interface Envelope {
  v: number;
  iv: string;
  ct: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** A fresh ECDH key pair. The private key is non-extractable; the public key can still be exported. */
export function makeClientKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey({ name: 'ECDH', namedCurve: CURVE }, false, ['deriveBits']);
}

/** The 65-byte SEC1 uncompressed public key. */
export async function exportPublicKey(publicKey: CryptoKey): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
}

/** The raw X coordinate of the shared point (32 bytes). */
export async function deriveSharedSecret(clientPrivateKey: CryptoKey, serverPublicRaw: Bytes): Promise<Bytes> {
  const serverPublicKey = await crypto.subtle.importKey('raw', serverPublicRaw, { name: 'ECDH', namedCurve: CURVE }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: serverPublicKey }, clientPrivateKey, SHARED_SECRET_BITS);
  return new Uint8Array(bits);
}

function deriveAesKey(secret: CryptoKey, salt: Bytes, label: string, extractable: boolean): Promise<CryptoKey> {
  const params = { name: 'HKDF', hash: 'SHA-256', salt, info: textEncoder.encode(label) };
  return crypto.subtle.deriveKey(params, secret, { name: 'AES-GCM', length: AES_KEY_BITS }, extractable, ['encrypt', 'decrypt']);
}

/** HKDF-SHA256 of the shared secret into the request key and the response key. `extractable` is true only in tests. */
export async function deriveChannelKeys(
  sharedSecret: Bytes,
  salt: Bytes,
  secureSessionId: string,
  extractable = false,
): Promise<ChannelKeys> {
  const secret = await crypto.subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey']);
  const requestKey = await deriveAesKey(secret, salt, `${INFO_PREFIX}${secureSessionId}|req`, extractable);
  const responseKey = await deriveAesKey(secret, salt, `${INFO_PREFIX}${secureSessionId}|res`, extractable);
  return { requestKey, responseKey };
}

/** The AAD of a response: the method and path, so an answer cannot be moved to another route. */
export function responseAad(method: string, path: string): string {
  return `${AAD_PREFIX}\n${method.toUpperCase()}\n${path}`;
}

/**
 * The AAD of a request (ADR 0019, amendment 2): the response AAD plus the exact If-Match and Idempotency-Key values,
 * each empty when absent. Why: changing either plain header, or replaying the body with a fresh key, breaks the tag.
 */
export function requestAad(method: string, path: string, ifMatch: string, idempotencyKey: string): string {
  return `${responseAad(method, path)}\n${ifMatch}\n${idempotencyKey}`;
}

function aesParams(iv: Bytes, aad: string): AesGcmParams {
  return { name: 'AES-GCM', iv, tagLength: TAG_BITS, additionalData: textEncoder.encode(aad) };
}

/** Encrypts the plain JSON text into an envelope. The caller supplies the IV (12 fresh random bytes in real use). */
export async function encryptBody(key: CryptoKey, iv: Bytes, aad: string, plainText: string): Promise<Envelope> {
  const sealed = await crypto.subtle.encrypt(aesParams(iv, aad), key, textEncoder.encode(plainText));
  return { v: PROTOCOL_VERSION, iv: toBase64Url(iv), ct: toBase64Url(new Uint8Array(sealed)) };
}

/** Decrypts an envelope into the plain JSON text. Throws when the envelope is malformed or the tag does not verify. */
export async function decryptBody(key: CryptoKey, envelope: unknown, aad: string): Promise<string> {
  const candidate = envelope as Partial<Envelope> | null;
  if (typeof candidate?.iv !== 'string' || typeof candidate.ct !== 'string' || candidate.v !== PROTOCOL_VERSION) {
    throw new Error('Not a secure envelope.');
  }
  const iv = fromBase64Url(candidate.iv);
  if (iv.length !== IV_BYTES) {
    throw new Error('Bad IV length.');
  }
  const plain = await crypto.subtle.decrypt(aesParams(iv, aad), key, fromBase64Url(candidate.ct));
  return textDecoder.decode(plain);
}

/** 12 fresh random bytes: a new IV for every body, never a counter. */
export function newIv(): Bytes {
  return crypto.getRandomValues(new Uint8Array(IV_BYTES));
}
