// What ended a wrecked voyage, worked out from the board the page holds and the last direction sailed. Display only:
// the server decided the voyage was lost; this only chooses the sentence.
import type { Direction } from '../api/sessionApi';
import type { Board, GameState, Position } from '../api/types';

export type WreckCause = 'rocks' | 'edge' | 'unknown';

const STEP_OF: Record<Direction, Position> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
  east: { x: 1, y: 0 },
};

/** The rock or the edge the Argo ran into. `direction` is null when this page did not sail it (a reloaded voyage). */
export function wreckCauseOf(board: Board, position: Position, direction: Direction | null): WreckCause {
  if (direction === null) {
    return 'unknown';
  }
  const step = STEP_OF[direction];
  const x = position.x + step.x;
  const y = position.y + step.y;
  if (x < 0 || y < 0 || x >= board.width || y >= board.height) {
    return 'edge';
  }
  return board.walls.some((wall) => wall.x === x && wall.y === y) ? 'rocks' : 'unknown';
}

/** A voyage that ended with provisions left was wrecked (the server's crash rule). */
export function isWreck(state: GameState): boolean {
  return state.status === 'lost' && state.movesRemaining > 0;
}

/** True only for a wreck made on this page, so the shake and the flash never replay for a reloaded voyage. */
export function isFreshWreck(state: GameState | null, lastDirection: Direction | null): boolean {
  return state !== null && isWreck(state) && lastDirection !== null;
}
