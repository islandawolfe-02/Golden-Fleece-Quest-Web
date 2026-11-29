// While the voyage is on: provisions and treasures, both from the server's snapshot.
import type { Board, GameState } from '../api/types';
import { Provisions } from '../components/Provisions';
import { Treasures } from '../components/Treasures';

interface VoyagePanelProps {
  board: Board;
  state: GameState;
}

export function VoyagePanel({ board, state }: VoyagePanelProps) {
  return (
    <section className="panel-voyage" aria-label="Voyage">
      <Provisions movesRemaining={state.movesRemaining} />
      <Treasures treasures={board.treasures} collected={state.collected} />
    </section>
  );
}
