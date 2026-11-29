// The words for the polite status line. They only repeat values the server sent (position, moves left, score,
// collected, status); nothing here decides whether a move was legal or what the score is.
import type { Direction } from '../api/sessionApi';
import type { GameState } from '../api/types';

const WON_STATUS = 'won';
const PLAYING_STATUS = 'playing';
const LOST_STATUS = 'lost';

function movesLeftText(movesRemaining: number): string {
  return `${movesRemaining} ${movesRemaining === 1 ? 'move' : 'moves'} left.`;
}

/** What to say after a New game or Load session. */
export function describeOpened(state: GameState | null): string {
  if (state === null) {
    return '';
  }
  if (state.status === WON_STATUS) {
    return `This voyage was won with score ${state.score}.`;
  }
  if (state.status !== PLAYING_STATUS) {
    return `This voyage is over: ${state.status}.`;
  }
  return `Voyage ready at (${state.position.x},${state.position.y}). ${movesLeftText(state.movesRemaining)}`;
}

/** What to say after the server accepted a move. `before` is the confirmed state the click started from. */
export function describeMove(direction: Direction, before: GameState | null, after: GameState): string {
  if (after.status === WON_STATUS) {
    return `The Golden Fleece is won, with score ${after.score}.`;
  }
  if (after.status === LOST_STATUS) {
    // The server ends a voyage as lost when the provisions run out, or (generated boards) when the Argo hits a rock or the edge.
    return after.movesRemaining > 0 ? 'The Argo was wrecked. The voyage is over.' : 'The provisions are gone. The voyage is over.';
  }
  if (after.status !== PLAYING_STATUS) {
    return `The voyage is over: ${after.status}.`;
  }
  const treasureText = before !== null && after.collected.length > before.collected.length ? ' Treasure collected.' : '';
  return `Moved ${direction} to (${after.position.x},${after.position.y}).${treasureText} ${movesLeftText(after.movesRemaining)}`;
}
