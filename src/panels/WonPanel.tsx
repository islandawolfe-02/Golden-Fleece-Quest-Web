// The Fleece is won. The score is the server's; the days used is only the starting provisions minus the days left.
import type { Board, GameState } from '../api/types';

interface WonPanelProps {
  board: Board;
  state: GameState;
}

export function WonPanel({ board, state }: WonPanelProps) {
  return (
    <section className="panel-won" aria-label="Won">
      <p>You brought home the Golden Fleece.</p>
      <p>
        Score {state.score}, {board.initialMoves - state.movesRemaining} days used.
      </p>
    </section>
  );
}
