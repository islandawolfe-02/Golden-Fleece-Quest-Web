// The player's ship on the chart. The cell label names it for screen readers, so the glyph is decorative.
// It shares layoutId "argo" between squares (ArgoGlyph), so Motion glides it from one square to the next.
// After a blocked move with a rock ahead it also nudges toward the rock and springs back. The wrapper is always the
// same element and only its animation changes, so the shared glyph is never remounted when a bump starts or clears.
import { motion, useReducedMotion } from 'motion/react';
import type { Facing } from '../game/facing';
import { bumpOffsetOf, type BumpCue } from '../motion/bump';
import { BUMP_MS } from '../motion/springs';
import { ArgoGlyph } from './ArgoGlyph';

const MS_PER_SECOND = 1000;
// Out and back: the middle keyframe is the nudge. The peak is 40% of the way through.
const BUMP_PEAK_FRACTION = 0.4;
const BUMP_TIMES = [0, BUMP_PEAK_FRACTION, 1];
const AT_REST = { x: 0, y: 0 };

interface ArgoTokenProps {
  bump?: BumpCue | null;
  facing: Facing;
  strokes: number;
}

export function ArgoToken({ bump = null, facing, strokes }: ArgoTokenProps) {
  const reduced = useReducedMotion() === true;
  // Reduced motion: no nudge at all; the error notice carries the message.
  const cue = reduced ? null : bump;
  const { x, y } = cue === null ? AT_REST : bumpOffsetOf(cue.direction);
  return (
    <motion.span
      className="bump"
      data-bump={cue === null ? undefined : cue.direction}
      animate={cue === null ? AT_REST : { x: [0, x, 0], y: [0, y, 0] }}
      transition={{ duration: BUMP_MS / MS_PER_SECOND, times: BUMP_TIMES, ease: 'easeOut' }}
    >
      <ArgoGlyph facing={facing} strokes={strokes} />
    </motion.span>
  );
}
