// The rock bump: when the server refuses a move with ILLEGAL_ACTION and the square ahead is a rock on the board the
// page already holds, the Argo nudges toward the rock and springs back. The server maps both a wall and the board's
// edge to ILLEGAL_ACTION, so at an edge there is no bump (the error notice says it). The server stays the authority:
// the page only decides which small picture to show, never whether the move was legal.
import { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import type { Board, Position } from '../api/types';
import { BUMP_DISTANCE_PX } from './springs';

const ILLEGAL_ACTION_CODE = 'ILLEGAL_ACTION';

export interface BumpCue {
  direction: Direction;
  /** The click's Idempotency-Key: a new click gives a new key, so the same direction can bump again. */
  key: string;
}

/** The cue for a failed move, or null when the failure was anything other than a blocked way with a rock ahead. */
export function bumpCueOf(error: Error, direction: Direction, key: string, rockAhead: boolean): BumpCue | null {
  if (!(error instanceof ApiRequestError) || error.code !== ILLEGAL_ACTION_CODE || !rockAhead) {
    return null;
  }
  return { direction, key };
}

/** North is y minus one and east is x plus one (the board's own rule), in pixels on the screen. */
export function bumpOffsetOf(direction: Direction): { x: number; y: number } {
  if (direction === 'north') {
    return { x: 0, y: -BUMP_DISTANCE_PX };
  }
  if (direction === 'south') {
    return { x: 0, y: BUMP_DISTANCE_PX };
  }
  return { x: direction === 'east' ? BUMP_DISTANCE_PX : -BUMP_DISTANCE_PX, y: 0 };
}

/** True when the square one step from `position` is a wall on this board. Off the board is not a wall (it is the edge). */
export function isRockAhead(board: Board | null, position: Position | null, direction: Direction): boolean {
  if (board === null || position === null) {
    return false;
  }
  const offset = bumpOffsetOf(direction);
  const step = { x: Math.sign(offset.x), y: Math.sign(offset.y) };
  return board.walls.some((wall) => wall.x === position.x + step.x && wall.y === position.y + step.y);
}
