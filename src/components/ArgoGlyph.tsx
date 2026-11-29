// The ship as a drawing. Every Argo on the chart uses the same layoutId, so when a move puts it in the next square
// Motion glides it there from the old one. Decorative: the chart cell's own label names the ship for a screen reader.
import { motion, useReducedMotion } from 'motion/react';
import type { Facing } from '../game/facing';
import { ARGO_LAYOUT_ID } from '../motion/springs';
import { ArgoShip } from './art/ArgoShip';

export function ArgoGlyph({ facing, strokes }: { facing: Facing; strokes: number }) {
  // With reduced motion the glyph has no layoutId at all. MotionConfig alone still let one frame of the morph show
  // (the browser check caught a scale-and-shift matrix), so the shared element is simply not shared: the ship jumps.
  const reduced = useReducedMotion() === true;
  return (
    <motion.span layoutId={reduced ? undefined : ARGO_LAYOUT_ID} className="argo" aria-hidden="true">
      <ArgoShip facing={facing} strokes={strokes} />
    </motion.span>
  );
}
