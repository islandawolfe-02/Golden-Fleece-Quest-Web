// The Fleece is won. The score is the server's. Days used is the starting provisions (the stored board's initialMoves)
// minus the days left: both come from the server, so it is right after a reload too and needs no saved value.
// The Fleece rises over the Iolcus lighthouse (Motion drops the rise for reduced motion, which shows the still scene).
import { motion, useReducedMotion } from 'motion/react';
import type { Board, GameState } from '../api/types';
import { Lighthouse } from '../components/art/PlaceMarks';
import { TreasureIcon } from '../components/art/TreasureIcons';
import { foundTreasureNames, joinNames } from '../game/treasureArt';
import { FLEECE_RISE_FROM_Y, SCREEN_SPRING } from '../motion/springs';

interface WonPanelProps {
  board: Board;
  state: GameState;
}

export function WonPanel({ board, state }: WonPanelProps) {
  const reduced = useReducedMotion() === true;
  const found = joinNames(foundTreasureNames(board.treasures, state.collected));
  return (
    <section className="panel-won card" aria-label="Won">
      <div className="win-scene" aria-hidden="true">
        <Lighthouse />
        <motion.span
          className="fleece"
          initial={reduced ? false : { y: FLEECE_RISE_FROM_Y, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={SCREEN_SPRING}
        >
          <TreasureIcon art="fleece" />
        </motion.span>
      </div>
      <p>The Argo brought home the Golden Fleece.</p>
      <p>Iolcus cheers as the Argo comes home.</p>
      <div className="win-summary">
        <p>
          Score {state.score}, {board.initialMoves - state.movesRemaining} days used.
        </p>
        <p>Treasures found: {found}.</p>
      </div>
    </section>
  );
}
