// One square of the chart. What it is comes from the stored board; where the ship is comes from the confirmed state.
import { motion } from 'motion/react';
import type { BumpCue } from '../motion/bump';
import type { RockSlide } from '../motion/rocks';
import { SCREEN_SPRING, TREASURE_POP_FROM_SCALE } from '../motion/springs';
import { ArgoToken } from './ArgoToken';

export type CellKind = 'wall' | 'treasure' | 'exit' | 'sea';

interface ChartCellProps {
  x: number;
  y: number;
  kind: CellKind;
  hasShip: boolean;
  /** Only meaningful for a treasure cell. */
  isCollected: boolean;
  /** Only used by the cell the ship is on. */
  bump?: BumpCue | null;
  /** Only used by a wall: set when the rocks slide in on a new voyage. */
  rockSlide?: RockSlide | null;
}

/** What the ship sits on, so a screen reader still hears about the exit or the treasure under it. */
function underShip(kind: CellKind, isCollected: boolean): string {
  if (kind === 'exit') {
    return ', on the Exit';
  }
  if (kind === 'treasure') {
    return isCollected ? ', on a collected treasure' : ', on a treasure';
  }
  return '';
}

/** "Row 3, column 5: Clashing Rocks". Rows and columns count from 1 for people; data-x and data-y count from 0. */
function labelOf({ x, y, kind, hasShip, isCollected }: ChartCellProps): string {
  const place = `Row ${y + 1}, column ${x + 1}: `;
  if (kind === 'wall') {
    return `${place}Clashing Rocks`;
  }
  if (hasShip) {
    return `${place}You, aboard the Argo${underShip(kind, isCollected)}`;
  }
  if (kind === 'treasure') {
    return isCollected ? `${place}Treasure collected` : `${place}Treasure`;
  }
  return kind === 'exit' ? `${place}Exit` : `${place}Open sea`;
}

function classOf(kind: CellKind, hasShip: boolean): string {
  if (kind === 'wall') {
    return 'cell wall';
  }
  return hasShip ? 'cell player' : 'cell';
}

/** The words or glyph in a cell. A collected treasure's check pops in (Motion drops the pop for reduced motion). */
function CellSymbol({ kind, isCollected }: { kind: CellKind; isCollected: boolean }) {
  if (kind === 'treasure' && isCollected) {
    return (
      <motion.span
        className="treasure-check"
        initial={{ scale: TREASURE_POP_FROM_SCALE }}
        animate={{ scale: 1 }}
        transition={SCREEN_SPRING}
      >
        ✓
      </motion.span>
    );
  }
  if (kind === 'treasure') {
    return <>T</>;
  }
  return <>{kind === 'exit' ? 'exit' : ''}</>;
}

export function ChartCell(props: ChartCellProps) {
  const { x, y, kind, hasShip, isCollected, bump = null, rockSlide = null } = props;
  const common = {
    role: 'gridcell',
    className: classOf(kind, hasShip),
    'data-kind': kind,
    'data-x': x,
    'data-y': y,
    'aria-label': labelOf(props),
  };
  const content = hasShip ? <ArgoToken bump={bump} /> : <CellSymbol kind={kind} isCollected={isCollected} />;
  if (kind === 'wall' && rockSlide !== null) {
    return (
      <motion.div
        {...common}
        data-rock-slide="in"
        initial={{ opacity: 0, x: rockSlide.fromX }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ ...SCREEN_SPRING, delay: rockSlide.delaySeconds }}
      >
        {content}
      </motion.div>
    );
  }
  return <div {...common}>{content}</div>;
}
