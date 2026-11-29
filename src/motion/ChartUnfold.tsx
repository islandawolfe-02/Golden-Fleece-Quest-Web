// Wraps the chart. When a voyage starts or another one is opened the wrapper is made new (its key changes), so the chart unfolds
// once. Before a voyage, and on a first page load, the blank chart simply appears.
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { chooseUnfold } from './transitions';

interface ChartUnfoldProps {
  /** True once the server has given a board. */
  hasVoyage: boolean;
  /** The active session id: a different voyage makes a new chart, so it unfolds (and its rocks slide) again. */
  voyageKey: string;
  children: ReactNode;
}

export function ChartUnfold({ hasVoyage, voyageKey, children }: ChartUnfoldProps) {
  const reduced = useReducedMotion() === true;
  const { initial, animate, transition } = chooseUnfold(reduced);
  return (
    <motion.div
      key={hasVoyage ? `voyage-${voyageKey}` : 'blank-chart'}
      className="chart-frame"
      initial={hasVoyage ? initial : false}
      animate={animate}
      transition={transition}
    >
      {children}
    </motion.div>
  );
}
