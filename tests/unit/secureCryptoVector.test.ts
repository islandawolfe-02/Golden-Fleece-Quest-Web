import { describe, expect, test } from 'vitest';
import { fromBase64Url, toBase64Url, type Bytes } from '../../src/crypto/base64url';
import { decryptBody, deriveChannelKeys, deriveSharedSecret, encryptBody, requestAad } from '../../src/crypto/secureCrypto';

// The known-answer vector of ADR 0019. Every expected value is a literal from the ADR (computed with node:crypto);
// the backend reproduces the same lines, so a pass here means the two halves interoperate.
const CLIENT_PUBLIC = 'BAIX5hfwtkQ5KCePlpmeaaI6TywVK99tbN9m5bgCgtTtGUp968uXcS0t2jyoWqh2Wlb0X8dYWZZS8ol8ZTBuV5Q';
const SERVER_PUBLIC = 'BNZak5d8qj0bCBhS_1ennkZfFmBXcwS66tUF3TpIWJzzUBheiVNy32Ih6joTdVfkc_3bZ1XwW9UHw8Uz_OnJEoU';
const SHARED_SECRET = 'zPwmH1gZPJjKStSlO7rG8O4pvE1IQ4CQRGkIYiynmvY';
const REQUEST_KEY = '1VcXVSOLJy_ONc_q8-fzA6WbRRn4uaEcW9KQMuRxqQs';
const RESPONSE_KEY = 'IvTpL8JM3blum5DpWhLutkGxg9E1AMuLoSg3Ygwoeio';
const CIPHERTEXT = 'a3kIbys7DJfk7Y9O2ydr4gucYlwQ-6rqWAc2Y0XL-sXm_tDlplbeG0_VleFkvhPlY9I';
const SESSION_ID = '00112233445566778899aabbccddeeff';
const PLAINTEXT = '{"type":"move","direction":"east"}';
const PATH = '/api/sessions/s1/actions';
const IF_MATCH = '"7"';
const IDEMPOTENCY_KEY = '11111111-1111-4111-8111-111111111111';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const CLIENT_PRIVATE_BYTE = 0x11;
const SALT_BYTE = 0x33;
const IV_BYTE = 0x44;
const X_START = 1;
const Y_START = 33;

function filled(length: number, value: number): Bytes {
  return new Uint8Array(length).fill(value);
}

// Web Crypto cannot import a raw private scalar, so the vector's private key goes in as a JWK built from its public point.
async function importVectorClientKey(): Promise<CryptoKey> {
  const publicRaw = fromBase64Url(CLIENT_PUBLIC);
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: toBase64Url(publicRaw.slice(X_START, Y_START)),
    y: toBase64Url(publicRaw.slice(Y_START)),
    d: toBase64Url(filled(KEY_BYTES, CLIENT_PRIVATE_BYTE)),
  };
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}

async function vectorKeys(extractable: boolean): ReturnType<typeof deriveChannelKeys> {
  const secret = await deriveSharedSecret(await importVectorClientKey(), fromBase64Url(SERVER_PUBLIC));
  return deriveChannelKeys(secret, filled(KEY_BYTES, SALT_BYTE), SESSION_ID, extractable);
}

async function rawOf(key: CryptoKey): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
}

describe('ADR 0019 known-answer vector', () => {
  test('the shared secret matches the vector', async () => {
    const secret = await deriveSharedSecret(await importVectorClientKey(), fromBase64Url(SERVER_PUBLIC));

    expect(toBase64Url(secret)).toBe(SHARED_SECRET);
  });

  test('both HKDF keys match the vector', async () => {
    const keys = await vectorKeys(true);

    expect(await rawOf(keys.requestKey)).toBe(REQUEST_KEY);
    expect(await rawOf(keys.responseKey)).toBe(RESPONSE_KEY);
  });

  test('the request envelope matches the vector byte for byte, and decrypts back', async () => {
    const keys = await vectorKeys(false);

    const envelope = await encryptBody(keys.requestKey, filled(IV_BYTES, IV_BYTE), requestAad('POST', PATH, IF_MATCH, IDEMPOTENCY_KEY), PLAINTEXT);

    expect(envelope).toEqual({ v: 1, iv: 'RERERERERERERERE', ct: CIPHERTEXT });
    expect(await decryptBody(keys.requestKey, envelope, requestAad('POST', PATH, IF_MATCH, IDEMPOTENCY_KEY))).toBe(PLAINTEXT);
  });

  test('a body moved to another route does not decrypt', async () => {
    const keys = await vectorKeys(false);
    const envelope = await encryptBody(keys.requestKey, filled(IV_BYTES, IV_BYTE), requestAad('POST', PATH, IF_MATCH, IDEMPOTENCY_KEY), PLAINTEXT);

    await expect(decryptBody(keys.requestKey, envelope, requestAad('POST', '/api/sessions/s2/actions', IF_MATCH, IDEMPOTENCY_KEY))).rejects.toThrow();
  });
});

describe('the request AAD binds the plain headers (amendment 2)', () => {
  test('a changed If-Match or Idempotency-Key does not decrypt', async () => {
    const keys = await vectorKeys(false);
    const envelope = await encryptBody(keys.requestKey, filled(IV_BYTES, IV_BYTE), requestAad('POST', PATH, IF_MATCH, IDEMPOTENCY_KEY), PLAINTEXT);

    await expect(decryptBody(keys.requestKey, envelope, requestAad('POST', PATH, '"8"', IDEMPOTENCY_KEY))).rejects.toThrow();
    await expect(decryptBody(keys.requestKey, envelope, requestAad('POST', PATH, IF_MATCH, 'other-key'))).rejects.toThrow();
  });
});
