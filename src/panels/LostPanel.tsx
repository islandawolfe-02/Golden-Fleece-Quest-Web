// The voyage ended without the Fleece. Two scenes: out of provisions (the days ran out), and wrecked (a rock or the
// edge on a generated board). Which one is worked out from the server's state alone (a loss with provisions left is a
// wreck); what hit the Argo comes from the board the page holds and the last direction sailed on this page.
import type { Direction } from '../api/sessionApi';
import type { Board, GameState } from '../api/types';
import { WreckScene } from '../components/art/WreckScene';
import { isWreck, wreckCauseOf, type WreckCause } from '../game/wreck';

interface LostPanelProps {
  board: Board;
  state: GameState;
  /** The last direction sailed on this page; null when the voyage was only opened. */
  lastDirection: Direction | null;
}

const WRECK_SENTENCES: Record<WreckCause, string> = {
  rocks: 'The Argo struck the Clashing Rocks.',
  edge: 'The Argo sailed past the edge of the known world.',
  unknown: 'The Argo was wrecked.',
};

export function LostPanel({ board, state, lastDirection }: LostPanelProps) {
  if (!isWreck(state)) {
    return (
      <section className="panel-lost card" data-scene="provisions" aria-label="Lost">
        <p>The provisions ran out within sight of Iolcus.</p>
        <p>Score {state.score}.</p>
      </section>
    );
  }
  const cause = wreckCauseOf(board, state.position, lastDirection);
  return (
    <section className="panel-lost card" data-scene="wreck" aria-label="Lost">
      <div className="wreck-art">
        <WreckScene />
        {lastDirection !== null && <span className="wreck-flash" aria-hidden="true" />}
      </div>
      <p>{WRECK_SENTENCES[cause]}</p>
      <p>Score {state.score}.</p>
    </section>
  );
}
