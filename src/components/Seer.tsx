// Ask the seer: the supplied #hint button and #hint-result text. The result is a polite live region that stays
// mounted (empty and visually hidden until there is advice), so a screen reader announces the text when it arrives.
import type { HintAdvice } from '../api/types';
import { describeAdvice } from './seerText';

interface SeerProps {
  advice: HintAdvice | null;
  canAsk: boolean;
  onAsk: () => void;
}

export function Seer({ advice, canAsk, onAsk }: SeerProps) {
  return (
    <section className="seer" aria-label="Ask the seer">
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
      <p id="hint-result" className={advice === null ? 'sr-empty' : 'hint'} aria-live="polite">
        {advice === null ? '' : describeAdvice(advice)}
      </p>
    </section>
  );
}
