// The side panel changes with the phase (harbour, voyage, won, lost). The old panel plays its exit first and the new
// one enters after it ("wait"), so two panels are never on screen together. The first panel appears with no entrance.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { chooseTransition } from './transitions';

interface PhaseTransitionProps {
  /** A new value starts the exit of the old panel and the entrance of the new one. */
  phase: string;
  children: ReactNode;
}

export function PhaseTransition({ phase, children }: PhaseTransitionProps) {
  // useReducedMotion is null until the browser has answered; treat that as "not reduced".
  const reduced = useReducedMotion() === true;
  const { initial, animate, exit, transition } = chooseTransition(reduced);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={phase} initial={initial} animate={animate} exit={exit} transition={transition}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
