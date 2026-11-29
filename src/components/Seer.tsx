// Ask the seer: the supplied #hint button and #hint-result text (hidden until there is advice).
import type { HintAdvice } from '../api/types';
import { describeAdvice } from './seerText';

interface SeerProps {
  advice: HintAdvice | null;
  canAsk: boolean;
  onAsk: () => void;
}

export function Seer({ advice, canAsk, onAsk }: SeerProps) {
  return (
    <>
      <button id="hint" type="button" disabled={!canAsk} onClick={onAsk}>
        Hint
      </button>
      <p id="hint-result" className="hint" hidden={advice === null}>
        {advice === null ? '' : describeAdvice(advice)}
      </p>
    </>
  );
}
