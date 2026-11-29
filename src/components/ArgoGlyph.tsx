// The ship as a small gold label. The quay in the harbour and the token on the chart both use it with the same
// layoutId, so when a voyage starts Motion moves the one into the place of the other, and a move glides the token to
// the next cell. Decorative: the chart cell's own label names the ship for a screen reader.
import { motion, useReducedMotion } from 'motion/react';
import { ARGO_LAYOUT_ID } from '../motion/springs';

export function ArgoGlyph({ text }: { text: string }) {
  // With reduced motion the glyph has no layoutId at all. MotionConfig alone still let one frame of the morph show
  // (the browser check caught a scale-and-shift matrix), so the shared element is simply not shared: the token jumps.
  const reduced = useReducedMotion() === true;
  return (
    <motion.span layoutId={reduced ? undefined : ARGO_LAYOUT_ID} className="argo" aria-hidden="true">
      {text}
    </motion.span>
  );
}
