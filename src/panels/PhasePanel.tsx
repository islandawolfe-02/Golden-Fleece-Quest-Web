// Picks the side panel for the phase. Needs a board and a state; before a voyage (the title is on screen) there is none.
import type { Direction } from '../api/sessionApi';
import type { Board, GameState } from '../api/types';
import type { Phase } from '../game/phase';
import { LostPanel } from './LostPanel';
import { VoyagePanel } from './VoyagePanel';
import { WonPanel } from './WonPanel';

interface PhasePanelProps {
  phase: Phase;
  board: Board | null;
  state: GameState | null;
  /** The last direction sailed on this page (what a wreck is told from). */
  lastDirection: Direction | null;
}

export function PhasePanel({ phase, board, state, lastDirection }: PhasePanelProps) {
  if (board === null || state === null) {
    return null;
  }
  if (phase === 'voyage') {
    return <VoyagePanel board={board} state={state} />;
  }
  return phase === 'won' ? <WonPanel board={board} state={state} /> : <LostPanel board={board} state={state} lastDirection={lastDirection} />;
}
