// The five values the supplied checker reads. Each [data-field] holds ONLY the value (no units, no labels inside),
// so the text is exactly "(0,0)", "6", "0", "none", "playing". Labels sit in the sibling <dt>.
import type { GameState } from '../api/types';

const NOT_STARTED = '-';
const NOTHING_COLLECTED = 'none';

interface ReadoutsProps {
  /** null before a voyage. */
  state: GameState | null;
}

function collectedText(collected: string[]): string {
  return collected.length > 0 ? collected.join(', ') : NOTHING_COLLECTED;
}

export function Readouts({ state }: ReadoutsProps) {
  return (
    <dl id="state" className="state card">
      <div className="stat">
        <dt>Position</dt>
        <dd data-field="position">{state === null ? NOT_STARTED : `(${state.position.x},${state.position.y})`}</dd>
      </div>
      <div className="stat">
        <dt>Score</dt>
        <dd data-field="score">{state === null ? NOT_STARTED : String(state.score)}</dd>
      </div>
      <div className="stat">
        <dt>Status</dt>
        <dd data-field="status">{state === null ? NOT_STARTED : state.status}</dd>
      </div>
      {/* Kept for tests and screen readers, out of sight: the days are shown once in the provisions box, the found
          treasures once in the treasure list. */}
      <div className="visually-hidden">
        <dt>Moves remaining</dt>
        <dd data-field="movesRemaining">{state === null ? NOT_STARTED : String(state.movesRemaining)}</dd>
        <dt>Collected</dt>
        <dd data-field="collected">{state === null ? NOT_STARTED : collectedText(state.collected)}</dd>
      </div>
    </dl>
  );
}
