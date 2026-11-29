// The Fleece is won. The score is the server's; the days used is only the starting provisions minus the days left.
// The Fleece scales in (Motion drops the scale for reduced motion, where the static gold glow still shows).
import { motion } from 'motion/react';
import type { Board, GameState } from '../api/types';
import { TreasureIcon } from '../components/art/TreasureIcons';
import { FLEECE_FROM_SCALE, SCREEN_SPRING } from '../motion/springs';

interface WonPanelProps {
  board: Board;
  state: GameState;
}

export function WonPanel({ board, state }: WonPanelProps) {
  return (
    <section className="panel-won" aria-label="Won">
      <motion.span
        className="fleece"
        aria-hidden="true"
        initial={{ scale: FLEECE_FROM_SCALE, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SCREEN_SPRING}
      >
        <TreasureIcon art="fleece" />
      </motion.span>
      <p>The Argo brought home the Golden Fleece.</p>
      <p>Iolcus cheers as the Argo comes home.</p>
      <p>
        Score {state.score}, {board.initialMoves - state.movesRemaining} days used.
      </p>
    </section>
  );
}
