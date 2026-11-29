// One place for the TanStack Query keys, so the session cache is always read and written under the same key.

/** The cache key of one session's snapshot. */
export function sessionKey(sessionId: string): readonly ['session', string] {
  return ['session', sessionId];
}

/** The cache key of one fixed board (a board never changes, so it is never refetched). */
export function boardKey(boardId: string): readonly ['board', string] {
  return ['board', boardId];
}
