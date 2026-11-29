// One square of the chart. What it is comes from the stored board; where the ship is comes from the confirmed state.
import { motion } from 'motion/react';
import type { Facing } from '../game/facing';
import type { TreasureLook } from '../game/treasureArt';
import type { BumpCue } from '../motion/bump';
import type { RockSlide } from '../motion/rocks';
import { SCREEN_SPRING, TREASURE_POP_FROM_SCALE } from '../motion/springs';
import { HarbourMark, Lighthouse } from './art/PlaceMarks';
import { RocksArt } from './art/RocksArt';
import { TreasureIcon } from './art/TreasureIcons';
import { ArgoToken } from './ArgoToken';
import { fogLabel, labelOf, type CellKind } from './cellLabel';

export type { CellKind };

interface ChartCellProps {
  x: number;
  y: number;
  kind: CellKind;
  hasShip: boolean;
  /** Only meaningful for a treasure cell. */
  isCollected: boolean;
  /** Only for a treasure cell: its picture and name (null elsewhere). */
  treasure: TreasureLook | null;
  /** Only used by the cell the ship is on (null elsewhere). */
  bump: BumpCue | null;
  facing: Facing;
  strokes: number;
  /** Only used by a wall: set when the rocks slide in on a new voyage (null otherwise). */
  rockSlide: RockSlide | null;
  /** The square is covered by mist (fog of war): nothing of what lies in it is drawn or named. */
  isFogged: boolean;
}

function classOf(kind: CellKind, hasShip: boolean): string {
  if (kind === 'wall') {
    return 'cell wall';
  }
  return hasShip ? 'cell player' : 'cell';
}

/** The picture in a square without the ship. A collected treasure keeps its picture, dimmed, with a check that pops in. */
function CellArt({ kind, isCollected, treasure }: Pick<ChartCellProps, 'kind' | 'isCollected' | 'treasure'>) {
  if (kind === 'wall') {
    return <RocksArt />;
  }
  if (kind === 'exit') {
    return <Lighthouse />;
  }
  if (kind === 'start') {
    return <HarbourMark />;
  }
  if (kind !== 'treasure' || treasure === null) {
    return null;
  }
  return (
    <>
      <TreasureIcon art={treasure.art} />
      {isCollected && (
        <motion.span className="treasure-check" initial={{ scale: TREASURE_POP_FROM_SCALE }} animate={{ scale: 1 }} transition={SCREEN_SPRING}>
          ✓
        </motion.span>
      )}
    </>
  );
}

/** A square under mist: no kind, no picture and no name of what is under it. */
function FoggedCell({ x, y }: { x: number; y: number }) {
  return <div role="gridcell" className="cell fogged" data-kind="fog" data-x={x} data-y={y} aria-label={fogLabel(x, y)} />;
}

export function ChartCell(props: ChartCellProps) {
  const { x, y, kind, hasShip, isCollected, treasure, bump, facing, strokes, rockSlide, isFogged } = props;
  if (isFogged) {
    return <FoggedCell x={x} y={y} />;
  }
  const common = {
    role: 'gridcell',
    className: classOf(kind, hasShip),
    'data-kind': kind,
    'data-collected': kind === 'treasure' && isCollected ? 'true' : undefined,
    'data-x': x,
    'data-y': y,
    'aria-label': labelOf({ x, y, kind, hasShip, isCollected, treasure }),
  };
  const content = hasShip ? <ArgoToken bump={bump} facing={facing} strokes={strokes} /> : <CellArt kind={kind} isCollected={isCollected} treasure={treasure} />;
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
