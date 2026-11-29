// The win: a short burst of gold confetti. It never runs when the player has asked for less motion.
// The confetti library is passed in (a seam), so tests count calls and need no real canvas.
import type { CreateTypes, Options } from 'canvas-confetti';

/** canvas-confetti's `create`, passed in so a test can replace it. */
export type CreateConfetti = (canvas: HTMLCanvasElement, options: { resize: boolean; useWorker: boolean }) => CreateTypes;

export type ConfettiFire = (options?: Options) => unknown;

export interface GoldConfetti {
  fire: ConfettiFire;
  /** Stops any burst and takes the canvas away (called when the page unmounts). */
  remove: () => void;
}

/** Gold shades only (the design's one bold colour). */
const GOLD_COLORS = ['#E6B530', '#F2CF63', '#B8860B'];
const BURST_PARTICLES = 120;
const BURST_SPREAD_DEGREES = 80;
/** Fire from low on the page, so the gold rises across the chart. 0 is the top, 1 the bottom. */
const BURST_ORIGIN_Y = 0.7;

/** Our own canvas: hidden from screen readers (decoration), and sized and placed by the .confetti-canvas style rule. */
function makeConfettiCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

/**
 * Makes the cannon. The canvas is made on the first burst, not before, so a page that never wins (or that asked for
 * less motion) has no canvas at all. `useWorker` is off: a blob worker would need a looser CSP.
 */
export function makeGoldConfetti(create: CreateConfetti): GoldConfetti {
  let canvas: HTMLCanvasElement | null = null;
  let cannon: CreateTypes | null = null;
  return {
    fire: (options) => {
      if (canvas === null || cannon === null) {
        canvas = makeConfettiCanvas();
        document.body.appendChild(canvas);
        cannon = create(canvas, { resize: true, useWorker: false });
      }
      return cannon(options);
    },
    remove: () => {
      cannon?.reset();
      canvas?.remove();
      canvas = null;
      cannon = null;
    },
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
