// The title screen (owner decision D1): the name, the Argo lit on the horizon, and one Play button, nothing else. Play is the supplied #new-game.
// It is the page's first screen; once a voyage opens it lifts away like a horizon (a 150 ms fade for reduced motion).
// While it leaves it is inert and hidden from screen readers, so nothing on it can be used or read twice.
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { chooseTitleExit } from '../motion/transitions';
import { ArgoShip } from './art/ArgoShip';

interface TitleScreenProps {
  isBusy: boolean;
  onPlay: () => void;
}

export function TitleScreen({ isBusy, onPlay }: TitleScreenProps) {
  const reduced = useReducedMotion() === true;
  const isPresent = useIsPresent();
  const { exit, transition } = chooseTitleExit(reduced);
  return (
    <motion.section className="title-screen" exit={exit} transition={transition} inert={!isPresent} aria-hidden={isPresent ? undefined : true}>
      <h1>Golden Fleece Quest</h1>
      <div className="title-argo" aria-hidden="true">
        <ArgoShip facing="east" strokes={0} />
      </div>
      <div className="horizon" aria-hidden="true" />
      <button
        id="new-game"
        type="button"
        aria-disabled={isBusy}
        onClick={() => {
          if (!isBusy) {
            onPlay();
          }
        }}
      >
        Play
      </button>
    </motion.section>
  );
}
