// One place for the TanStack Query keys, so the session cache is always read and written under the same key.

/** The cache key of one session's snapshot. */
export function sessionKey(sessionId: string): readonly ['session', string] {
  return ['session', sessionId];
}
