// One setting for the whole page: Motion follows the player's operating-system choice (prefers-reduced-motion).
// With "user" and the setting on, Motion drops every transform and layout animation (slides, scales, the morph) and
// keeps only opacity changes.
import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';

export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
