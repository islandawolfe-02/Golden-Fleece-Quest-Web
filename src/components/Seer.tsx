// Ask the seer: the supplied #hint button and #hint-result text. The result is a polite live region that stays
// mounted with its space reserved (CSS), so a screen reader hears the text arrive and nothing on the page moves.
import type { HintAdvice } from '../api/types';
import { describeAdvice } from './seerText';

interface SeerProps {
  advice: HintAdvice | null;
  canAsk: boolean;
  onAsk: () => void;
}

export function Seer({ advice, canAsk, onAsk }: SeerProps) {
  return (
    <section className="seer card" aria-label="Ask the seer">
      <button
        id="hint"
        type="button"
        aria-disabled={!canAsk}
        onClick={() => {
          if (canAsk) {
            onAsk();
          }
        }}
      >
        Ask the seer
      </button>
      <p id="hint-result" className={advice === null ? 'hint-slot' : 'hint-slot hint'} aria-live="polite">
        {advice === null ? '' : describeAdvice(advice)}
      </p>
    </section>
  );
}
