// The rock bump: when the server refuses a move with ILLEGAL_ACTION, the Argo nudges toward the rock and springs back.
// Only that one code bumps. The cue only says which way; the server's answer already decided that the move failed.
import { ApiRequestError } from '../api/errors';
import type { Direction } from '../api/sessionApi';
import { BUMP_DISTANCE_PX } from './springs';

const ILLEGAL_ACTION_CODE = 'ILLEGAL_ACTION';

export interface BumpCue {
  direction: Direction;
  /** The click's Idempotency-Key: a new click gives a new key, so the same direction can bump again. */
  key: string;
}

/** The cue for a failed move, or null when the failure was anything other than a blocked way. */
export function bumpCueOf(error: Error, direction: Direction, key: string): BumpCue | null {
  if (!(error instanceof ApiRequestError) || error.code !== ILLEGAL_ACTION_CODE) {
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
