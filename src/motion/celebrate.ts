// The win: a short burst of gold confetti. It never runs when the player has asked for less motion.
// The confetti function is passed in (a seam), so tests count calls and no canvas is needed.
import type { Options } from 'canvas-confetti';

/** What canvas-confetti gives back from `create`: a function that throws one burst. */
export type ConfettiFire = (options?: Options) => unknown;

/** canvas-confetti's `create`, passed in so a test can replace it. */
export type CreateConfetti = (canvas: undefined, options: { resize: boolean; useWorker: boolean }) => ConfettiFire;

/** Gold shades only (the design's one bold colour). */
const GOLD_COLORS = ['#E6B530', '#F2CF63', '#B8860B'];
const BURST_PARTICLES = 120;
const BURST_SPREAD_DEGREES = 80;
/** Fire from low on the page, so the gold rises across the chart. 0 is the top, 1 the bottom. */
const BURST_ORIGIN_Y = 0.7;
const WON_STATUS = 'won';
const PLAYING_STATUS = 'playing';

/**
 * Makes the fire function. The canvas is created on the first burst, not before, so a page that never wins (or that
 * asked for less motion) has no canvas at all. `useWorker` is off: a blob worker would need a looser CSP.
 */
export function makeGoldConfetti(create: CreateConfetti): ConfettiFire {
  let fire: ConfettiFire | null = null;
  return (options) => {
    if (fire === null) {
      fire = create(undefined, { resize: true, useWorker: false });
    }
    return fire(options);
  };
}

/** Throws the burst unless motion is reduced. Returns true when it fired. */
export function celebrate(reduced: boolean, fire: ConfettiFire): boolean {
  if (reduced) {
    return false;
  }
  fire({
    particleCount: BURST_PARTICLES,
    spread: BURST_SPREAD_DEGREES,
    origin: { y: BURST_ORIGIN_Y },
    colors: GOLD_COLORS,
    disableForReducedMotion: true,
  });
  return true;
}

export interface SeenStatus {
  sessionId: string | null;
  status: string | null;
}

/** A win is celebrated only when this page watched the same session go from playing to won. A won session that is
 *  merely loaded, or reloaded, was never seen playing, so it is not celebrated (owner decision Q13). */
export function shouldCelebrate(before: SeenStatus, now: SeenStatus): boolean {
  return before.sessionId === now.sessionId && before.status === PLAYING_STATUS && now.status === WON_STATUS;
}
