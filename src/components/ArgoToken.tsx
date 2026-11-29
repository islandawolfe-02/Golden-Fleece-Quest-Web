// The player's ship on the chart. The cell label names it for screen readers, so the glyph is decorative.
// It shares layoutId "argo" with the quay glyph in the harbour (ArgoGlyph), so Motion can morph and glide it.
// After a blocked move it also nudges toward the rock and springs back (a wrapper, so the shared glyph is untouched).
import { motion, useReducedMotion } from 'motion/react';
import { bumpOffsetOf, type BumpCue } from '../motion/bump';
import { BUMP_MS } from '../motion/springs';
import { ArgoGlyph } from './ArgoGlyph';

const MS_PER_SECOND = 1000;
// Out and back: the middle keyframe is the nudge. The peak is 40% of the way through.
const BUMP_PEAK_FRACTION = 0.4;
const BUMP_TIMES = [0, BUMP_PEAK_FRACTION, 1];

export function ArgoToken({ bump = null }: { bump?: BumpCue | null }) {
  const reduced = useReducedMotion() === true;
  // Reduced motion: no nudge at all; the error notice carries the message.
  if (bump === null || reduced) {
    return <ArgoGlyph text="you" />;
  }
  const { x, y } = bumpOffsetOf(bump.direction);
  return (
    <motion.span
      key={bump.key}
      className="bump"
      data-bump={bump.direction}
      animate={{ x: [0, x, 0], y: [0, y, 0] }}
      transition={{ duration: BUMP_MS / MS_PER_SECOND, times: BUMP_TIMES, ease: 'easeOut' }}
    >
      <ArgoGlyph text="you" />
    </motion.span>
  );
}
