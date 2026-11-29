// The ship's log in the narrator's voice ("The Argo rows south past the Clashing Rocks."). It only retells what the
// server answered: whether a move was accepted, what was collected and whether the voyage ended all come from the server's state.
import type { Direction } from '../api/sessionApi';
import type { Board, GameState, Position } from '../api/types';
import { treasureLookAt } from './treasureArt';

const WON_STATUS = 'won';
const LOST_STATUS = 'lost';
const NEIGHBOUR_STEPS: Position[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

/** True when a rock sits on a square next to this one (up, down, left or right). */
function isRockBeside(board: Board, position: Position): boolean {
  return NEIGHBOUR_STEPS.some((step) => board.walls.some((wall) => wall.x === position.x + step.x && wall.y === position.y + step.y));
}

/** The name of the treasure this move took, or null when it took none. */
function takenTreasure(before: GameState | null, after: GameState, board: Board): string | null {
  const earlier = before === null ? [] : before.collected;
  const index = board.treasures.findIndex((treasure) => after.collected.includes(treasure.id) && !earlier.includes(treasure.id));
  return index < 0 ? null : treasureLookAt(index).name;
}

/** One sentence about a move the server accepted. `before` is the confirmed state the click started from. */
export function narrateMove(direction: Direction, before: GameState | null, after: GameState, board: Board): string {
  const rows = `The Argo rows ${direction}`;
  if (after.status === WON_STATUS) {
    return `${rows} and brings the Golden Fleece home to Iolcus.`;
  }
  if (after.status === LOST_STATUS) {
    // A voyage that ended with provisions left was wrecked (the server's crash rule on a generated board).
    return after.movesRemaining > 0 ? `${rows} and is wrecked.` : `${rows}. The provisions are gone.`;
  }
  const taken = takenTreasure(before, after, board);
  if (taken !== null) {
    return `${rows} and takes ${taken}.`;
  }
  return isRockBeside(board, after.position) ? `${rows} past the Clashing Rocks.` : `${rows}.`;
}
