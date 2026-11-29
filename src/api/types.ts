// Shapes copied from the API contract (api-endpoints.md S1) and the rules models. Wire JSON is camelCase.

export interface Position {
  x: number;
  y: number;
}

export interface Treasure {
  id: string;
  x: number;
  y: number;
  value: number;
}

export interface Board {
  id: string;
  name: string;
  width: number;
  height: number;
  start: Position;
  walls: Position[];
  treasures: Treasure[];
  exit: Position;
  initialMoves: number;
}

export interface GameState {
  position: Position;
  movesRemaining: number;
  score: number;
  collected: string[];
  status: string;
}

export interface SessionEnvelope {
  sessionId: string;
  boardId: string;
  state: GameState;
  id: string;
  // Required (owner, 2026-11-29): the backend has always sent the session's own board since backend step 5.
  board: Board;
}

/** The envelope plus the ETag the server sent with it (sent back as If-Match on the next move). */
export interface SessionSnapshot {
  session: SessionEnvelope;
  etag: string | null;
}

export interface HintAdvice {
  hint: unknown;
  source: string;
  requestId: string;
}
