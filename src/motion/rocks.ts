// The rocks slide into place once, when a new voyage starts. A loaded or reloaded voyage shows them where they are.
import { ROCK_FIRST_DELAY_MS, ROCK_STAGGER_MS } from './springs';

const MS_PER_SECOND = 1000;
const HALF = 2;
const PERCENT_PER_COLUMN = 100;

/** True only for a voyage that New game just made, and only when the player has not asked for less motion. */
export function shouldPlayRockSlide(isNewVoyage: boolean, reduced: boolean): boolean {
  return isNewVoyage && !reduced;
}

export interface RockSlide {
  /** Start offset as a percentage of the rock's own width: negative comes from the left edge, positive from the right. */
  fromX: string;
  delaySeconds: number;
}

/**
 * A rock on the left half starts in the left edge column and a rock on the right half in the right edge column, then
 * slides to its own square; later rocks wait a little longer. It starts by whole columns, never outside the chart:
 * a start outside the chart made a 320 px screen scroll sideways while the rocks moved (found by the 7 by 7 page check).
 */
export function rockSlideOf(x: number, boardWidth: number, rank: number): RockSlide {
  const isLeftHalf = x < (boardWidth - 1) / HALF;
  const columnsToEdge = isLeftHalf ? -x : boardWidth - 1 - x;
  return {
    fromX: `${columnsToEdge * PERCENT_PER_COLUMN}%`,
    delaySeconds: (ROCK_FIRST_DELAY_MS + rank * ROCK_STAGGER_MS) / MS_PER_SECOND,
  };
}
