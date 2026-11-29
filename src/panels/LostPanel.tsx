// The voyage ended without the Fleece. Only server values are repeated.
import type { GameState } from '../api/types';

interface LostPanelProps {
  state: GameState;
}

export function LostPanel({ state }: LostPanelProps) {
  return (
    <section className="panel-lost" aria-label="Lost">
      <p>
        The provisions ran out at ({state.position.x},{state.position.y}). Score {state.score}.
      </p>
    </section>
  );
}
