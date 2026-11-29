// One new Idempotency-Key per click (ADR-0007). The backend accepts 1 to 64 letters, digits, dot, underscore or dash.
const KEY_BYTES = 16;
const HEX_RADIX = 16;
const HEX_DIGITS_PER_BYTE = 2;

export function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // randomUUID exists only on https and localhost pages; getRandomValues works everywhere.
  const bytes = crypto.getRandomValues(new Uint8Array(KEY_BYTES));
  let key = '';
  for (const byte of bytes) {
    key += byte.toString(HEX_RADIX).padStart(HEX_DIGITS_PER_BYTE, '0');
  }
  return key;
}
