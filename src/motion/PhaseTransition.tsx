// The side panel changes with the phase (harbour, voyage, won, lost). The old panel plays its exit first and the new
// one enters after it ("wait"), so two panels are never on screen together. The first panel appears with no entrance.
// While the old panel leaves (about 350 ms) it is inert and hidden from screen readers: it must not take focus or be read.
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { chooseTransition } from './transitions';

interface PhaseTransitionProps {
  /** A new value starts the exit of the old panel and the entrance of the new one. */
  phase: string;
  children: ReactNode;
}

/** `isPresent` turns false the moment AnimatePresence starts this panel's exit. */
function PanelGuard({ children }: { children: ReactNode }) {
  const isPresent = useIsPresent();
  return (
    <div inert={!isPresent} aria-hidden={isPresent ? undefined : true}>
      {children}
    </div>
  );
}

export function PhaseTransition({ phase, children }: PhaseTransitionProps) {
  // useReducedMotion is null until the browser has answered; treat that as "not reduced".
  const reduced = useReducedMotion() === true;
  const { initial, animate, exit, transition } = chooseTransition(reduced);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={phase} className="phase-slot" initial={initial} animate={animate} exit={exit} transition={transition}>
        <PanelGuard>{children}</PanelGuard>
      </motion.div>
    </AnimatePresence>
  );
}
