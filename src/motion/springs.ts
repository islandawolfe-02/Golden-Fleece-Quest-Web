// The numbers behind every transition, each with its why. Tune these by eye; nothing else holds a motion number.
// Motion only answers the player (a new voyage, a move, a phase change). There is no idle animation anywhere.
import type { Transition } from 'motion/react';

const MS_PER_SECOND = 1000;

/** How long a screen change feels (plan section 5: 300 to 450 ms). Long enough to read as a move, short enough to wait for. */
export const PHASE_DURATION_MS = 350;

/** Under reduced motion every change is a plain cross-fade of this length (design section 3), never a movement. */
export const REDUCED_FADE_MS = 150;

/** How far a panel rises in and falls out. Small, so it reads as a settle and not as a slide across the page. */
export const PHASE_RISE_PX = 12;

/** The chart starts a little smaller and opens to full size ("unfolds"). 1 is full size. */
export const CHART_UNFOLD_FROM_SCALE = 0.96;

/**
 * The screen spring. A duration-based spring (one number that means "feels finished after this long") with a little
 * bounce, so the exit of the old panel, which the new panel waits for, always ends in about PHASE_DURATION_MS.
 */
export const SCREEN_SPRING: Transition = {
  type: 'spring',
  visualDuration: PHASE_DURATION_MS / MS_PER_SECOND,
  bounce: 0.2,
};

/** The reduced-motion cross-fade: a straight, short fade with no easing curve to notice. */
export const REDUCED_FADE: Transition = {
  duration: REDUCED_FADE_MS / MS_PER_SECOND,
  ease: 'linear',
};

/** The one shared-element name: the quay Argo and the board token are the same ship (Motion morphs between them). */
export const ARGO_LAYOUT_ID = 'argo';

/** How far the Argo nudges toward a rock it cannot pass. Small, so it reads as a bump and not as a move. */
export const BUMP_DISTANCE_PX = 6;

/** The bump goes out and comes back in this long: quick enough to feel like a knock. */
export const BUMP_MS = 260;

/** The Clashing Rocks slide in one after another, this far apart, so the eye can follow them. */
export const ROCK_STAGGER_MS = 40;

/** The rocks wait for the chart to open (the unfold takes PHASE_DURATION_MS) before the first one moves. */
export const ROCK_FIRST_DELAY_MS = 250;

/** A treasure's check starts small and pops to full size. 1 is full size. */
export const TREASURE_POP_FROM_SCALE = 0.4;

/** The Fleece on the win scene starts this many pixels below its place and rises. */
export const FLEECE_RISE_FROM_Y = 48;

/** The title screen lifts away over this long (owner decision D1: about 600 ms for the one big moment). */
export const TITLE_EXIT_MS = 600;

/** The title lifts by this share of its own height, as it fades: a horizon rising, not a curtain flung off. */
export const TITLE_LIFT_PERCENT = -12;

/** The game screen opens from this size to full size while the title leaves. 1 is full size. */
export const GAME_OPEN_FROM_SCALE = 0.94;
