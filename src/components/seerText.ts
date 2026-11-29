// The words under "Ask the seer". The checker looks for "(model)" or "(fallback)" in them (plan 2.2).
import type { HintAdvice } from '../api/types';

const MODEL_SOURCE = 'model';

interface ReadableHint {
  direction: string;
  explanation: string;
}

/** Reads { action: { direction }, explanation } from the server's hint. Anything else gives null. */
function readHint(hint: unknown): ReadableHint | null {
  if (typeof hint !== 'object' || hint === null) {
    return null;
  }
  const { action, explanation } = hint as { action?: { direction?: unknown }; explanation?: unknown };
  const direction = action?.direction;
  if (typeof direction !== 'string' || typeof explanation !== 'string') {
    return null;
  }
  return { direction, explanation };
}

export function describeAdvice(advice: HintAdvice): string {
  if (advice.hint === null) {
    return `The seer (${advice.source}) sees no permitted move.`;
  }
  const hint = readHint(advice.hint);
  if (hint === null) {
    return `The seer (${advice.source}) gave an answer the game cannot read.`;
  }
  if (advice.source === MODEL_SOURCE) {
    return `The seer (${advice.source}) says ${hint.direction}: ${hint.explanation}`;
  }
  // The honest label: this advice did not come from the model.
  return `The seer is unsure (${advice.source}): ${hint.direction}, ${hint.explanation}`;
}
