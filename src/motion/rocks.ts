// The rocks slide into place once, when a new voyage starts. A loaded or reloaded voyage shows them where they are.
import { ROCK_FIRST_DELAY_MS, ROCK_SLIDE_FROM_PX, ROCK_STAGGER_MS } from './springs';

const MS_PER_SECOND = 1000;
const HALF = 2;

/** True only for a voyage that New game just made, and only when the player has not asked for less motion. */
export function shouldPlayRockSlide(isNewVoyage: boolean, reduced: boolean): boolean {
  return isNewVoyage && !reduced;
}

export interface RockSlide {
  /** Start offset in pixels: negative comes from the left edge, positive from the right edge. */
  fromX: number;
  delaySeconds: number;
}

/** A rock on the left half comes from the left, on the right half from the right; later rocks wait a little longer. */
export function rockSlideOf(x: number, boardWidth: number, rank: number): RockSlide {
  const isLeftHalf = x < (boardWidth - 1) / HALF;
  return {
    fromX: isLeftHalf ? -ROCK_SLIDE_FROM_PX : ROCK_SLIDE_FROM_PX,
    delaySeconds: (ROCK_FIRST_DELAY_MS + rank * ROCK_STAGGER_MS) / MS_PER_SECOND,
  };
}
