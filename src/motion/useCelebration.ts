// Gives the voyage a function to call when a move made on THIS page wins. It is not tied to the status on screen: a
// won voyage that is only loaded, refetched or recovered after another tab's win must not throw confetti.
import confetti from 'canvas-confetti';
import { useReducedMotion } from 'motion/react';
import { useEffect } from 'react';
import { celebrate, makeGoldConfetti, type GoldConfetti } from './celebrate';

// One cannon for the page: the canvas library's own `create`, used on the first win.
const pageConfetti = makeGoldConfetti(confetti.create);

export function useCelebration(cannon: GoldConfetti = pageConfetti): () => void {
  const reduced = useReducedMotion() === true;
  // No canvas may linger after the page unmounts.
  useEffect(() => () => cannon.remove(), [cannon]);
  return () => {
    celebrate(reduced, cannon.fire);
  };
}
