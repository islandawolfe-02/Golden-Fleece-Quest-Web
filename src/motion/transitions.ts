// What a screen change does, as plain data for the motion components. "Reduced" is the player's own setting
// (prefers-reduced-motion): then nothing moves or scales, the new thing only fades in over REDUCED_FADE_MS.
import type { Target, Transition } from 'motion/react';
import { CHART_UNFOLD_FROM_SCALE, PHASE_RISE_PX, REDUCED_FADE, SCREEN_SPRING } from './springs';

export interface PanelMotion {
  initial: Target;
  animate: Target;
  exit: Target;
  transition: Transition;
}

export interface UnfoldMotion {
  initial: Target;
  animate: Target;
  transition: Transition;
}

/** Enter and exit for a phase panel. */
export function chooseTransition(reduced: boolean): PanelMotion {
  if (reduced) {
    return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: REDUCED_FADE };
  }
  return {
    initial: { opacity: 0, y: PHASE_RISE_PX },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -PHASE_RISE_PX },
    transition: SCREEN_SPRING,
  };
}

/** The chart opening when a voyage starts or is loaded. */
export function chooseUnfold(reduced: boolean): UnfoldMotion {
  if (reduced) {
    return { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: REDUCED_FADE };
  }
  return {
    initial: { opacity: 0, scale: CHART_UNFOLD_FROM_SCALE },
    animate: { opacity: 1, scale: 1 },
    transition: SCREEN_SPRING,
  };
}
