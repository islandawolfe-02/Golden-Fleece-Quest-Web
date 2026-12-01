// Base64url without padding (RFC 4648 section 5): the one encoding of every binary value on the secure wire.

/** Web Crypto only accepts bytes backed by a plain ArrayBuffer, so this is the byte type used for secure-channel data. */
export type Bytes = Uint8Array<ArrayBuffer>;

/** Bytes to base64url text, no "=" padding. */
export function toBase64Url(bytes: Bytes): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** base64url text to bytes. Throws on text that is not base64url. */
export function fromBase64Url(text: string): Bytes {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) {
    throw new Error('Not base64url text.');
  }
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
