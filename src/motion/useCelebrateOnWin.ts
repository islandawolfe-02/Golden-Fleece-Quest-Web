// Watches the active session's status and throws the confetti once when it goes from playing to won on this page.
import confetti from 'canvas-confetti';
import { useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { celebrate, makeGoldConfetti, shouldCelebrate, type ConfettiFire, type SeenStatus } from './celebrate';

// One fire function for the page: the canvas library's own `create`, made lazily on the first win.
const fireGoldConfetti = makeGoldConfetti(confetti.create);

export function useCelebrateOnWin(sessionId: string | null, status: string | null, fire: ConfettiFire = fireGoldConfetti): void {
  const reduced = useReducedMotion() === true;
  const lastSeen = useRef<SeenStatus>({ sessionId: null, status: null });
  useEffect(() => {
    const now = { sessionId, status };
    if (shouldCelebrate(lastSeen.current, now)) {
      celebrate(reduced, fire);
    }
    lastSeen.current = now;
  }, [sessionId, status, reduced, fire]);
}
