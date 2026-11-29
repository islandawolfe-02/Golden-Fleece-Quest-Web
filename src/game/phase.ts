// Which part of the voyage the page is in. It is read from the server's status, never worked out here.
import type { GameState } from '../api/types';

export type Phase = 'harbour' | 'voyage' | 'won' | 'lost';

/** `state` is null before a voyage. Any status other than playing or won is shown as the end of the voyage. */
export function phaseOf(state: GameState | null): Phase {
  if (state === null) {
    return 'harbour';
  }
  const { status } = state;
  if (status === 'playing') {
    return 'voyage';
  }
  return status === 'won' ? 'won' : 'lost';
}
