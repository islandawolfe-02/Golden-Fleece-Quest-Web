// The grid. Same id, role and class names as the supplied page (#board, .cell, .wall, .player, data-x, data-y).
// Rows are role="row" wrappers and cells role="gridcell", which is valid ARIA (the supplied cells sat in the grid directly).
// The grid sits inside a frame of art: a meander border and a compass rose (decoration only).
import { useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { Board, Position } from '../api/types';
import type { Facing } from '../game/facing';
import { treasureLookAt, type TreasureLook } from '../game/treasureArt';
import type { BumpCue } from '../motion/bump';
import { rockSlideOf, shouldPlayRockSlide, type RockSlide } from '../motion/rocks';
import { placeKey } from '../game/fog';
import { ChartGrain, CompassRose, MeanderFrame } from './art/ChartFrame';
import { ChartCell, type CellKind } from './ChartCell';

// Before a voyage there is no board from the server: a blank chart of this size is drawn, decorative only.
const PREVIEW_BOARD_SIZE = 7;

interface SeaChartProps {
  /** null before a voyage. */
  board: Board | null;
  /** null before a voyage. */
  position: Position | null;
  collected: string[];
  /** True right after Play or Reset made this voyage: the rocks slide in (never for a loaded voyage). */
  isNewVoyage?: boolean;
  /** Set after a blocked move: the Argo nudges toward the rock. */
  bump?: BumpCue | null;
  /** Which way the Argo faces, and how many times it has rowed (the oars row once for each move). */
  facing?: Facing;
  strokes?: number;
  /** The squares in sight, as "x,y". null means no fog: every square is shown (a chart drawn on its own). */
  revealed?: ReadonlySet<string> | null;
}

function samePlace(a: Position, x: number, y: number): boolean {
  return a.x === x && a.y === y;
}

/** What the board says is at this square (the ship is not part of the board). */
function kindAt(board: Board | null, x: number, y: number): CellKind {
  if (board === null) {
    return 'sea';
  }
  if (board.walls.some((wall) => samePlace(wall, x, y))) {
    return 'wall';
  }
  if (board.treasures.some((treasure) => samePlace(treasure, x, y))) {
    return 'treasure';
  }
  if (samePlace(board.exit, x, y)) {
    return 'exit';
  }
  return samePlace(board.start, x, y) ? 'start' : 'sea';
}

/** The picture and name of the treasure at this square, by its place in the board's list. */
function treasureAt(board: Board | null, x: number, y: number): TreasureLook | null {
  const index = board?.treasures.findIndex((item) => samePlace(item, x, y)) ?? -1;
  return index < 0 ? null : treasureLookAt(index);
}

function isCollectedAt(board: Board | null, collected: string[], x: number, y: number): boolean {
  const treasure = board?.treasures.find((item) => samePlace(item, x, y));
  return treasure !== undefined && collected.includes(treasure.id);
}

/** How this square's rock slides in, or null when it is not a rock or the slide is not playing. */
function slideAt(board: Board | null, playSlide: boolean, x: number, y: number): RockSlide | null {
  if (board === null || !playSlide) {
    return null;
  }
  const rank = board.walls.findIndex((wall) => samePlace(wall, x, y));
  return rank < 0 ? null : rockSlideOf(x, board.width, rank);
}

interface RowProps extends SeaChartProps {
  y: number;
  width: number;
  playSlide: boolean;
}

/** True when fog covers this square. No revealed set means no fog. */
function isCovered(revealed: ReadonlySet<string> | null, x: number, y: number): boolean {
  return revealed !== null && !revealed.has(placeKey(x, y));
}

function isShipAt(position: Position | null, x: number, y: number): boolean {
  return position !== null && samePlace(position, x, y);
}

/** The cells of one row. */
function cellsOfRow({ board, position, collected, bump = null, facing = 'east', strokes = 0, revealed = null, y, width, playSlide }: RowProps) {
  const cells = [];
  for (let x = 0; x < width; x += 1) {
    const hasShip = isShipAt(position, x, y);
    cells.push(
      <ChartCell
        key={x}
        x={x}
        y={y}
        kind={kindAt(board, x, y)}
        hasShip={hasShip}
        isCollected={isCollectedAt(board, collected, x, y)}
        treasure={treasureAt(board, x, y)}
        bump={hasShip ? bump : null}
        facing={facing}
        strokes={strokes}
        rockSlide={slideAt(board, playSlide, x, y)}
        isFogged={isCovered(revealed, x, y)}
      />,
    );
  }
  return cells;
}

export function SeaChart(props: SeaChartProps) {
  const { board, isNewVoyage = false } = props;
  const width = board?.width ?? PREVIEW_BOARD_SIZE;
  const height = board?.height ?? PREVIEW_BOARD_SIZE;
  // Decided once, when this chart is drawn: a later change (a Load session, reduced motion turned on and off) must not
  // swap the rock cells or replay the slide.
  const reduced = useReducedMotion() === true;
  const [playSlide] = useState(() => shouldPlayRockSlide(isNewVoyage, reduced));
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const cells = cellsOfRow({ ...props, y, width, playSlide });
    rows.push(
      <div key={y} role="row" className="chart-row">
        {cells}
      </div>,
    );
  }
  return (
    <div className="chart-art">
      <MeanderFrame />
      <div id="board" className="board" role="grid" aria-label="Board">
        {rows}
      </div>
      <ChartGrain />
      <CompassRose />
    </div>
  );
}
