// The grid. Same id, role and class names as the supplied page (#board, .cell, .wall, .player, data-x, data-y).
// Rows are role="row" wrappers and cells role="gridcell", which is valid ARIA (the supplied cells sat in the grid directly).
import { useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { Board, Position } from '../api/types';
import type { BumpCue } from '../motion/bump';
import { rockSlideOf, shouldPlayRockSlide, type RockSlide } from '../motion/rocks';
import { ChartCell, type CellKind } from './ChartCell';

// Before a voyage there is no board from the server: a blank chart of this size is drawn, decorative only.
const PREVIEW_BOARD_SIZE = 7;

interface SeaChartProps {
  /** null before a voyage. */
  board: Board | null;
  /** null before a voyage. */
  position: Position | null;
  collected: string[];
  /** True right after New game made this voyage: the rocks slide in (never for a loaded voyage). */
  isNewVoyage?: boolean;
  /** Set after a blocked move: the Argo nudges toward the rock. */
  bump?: BumpCue | null;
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
  return samePlace(board.exit, x, y) ? 'exit' : 'sea';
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

/** The cells of one row. */
function cellsOfRow({ board, position, collected, bump = null, y, width, playSlide }: RowProps) {
  const cells = [];
  for (let x = 0; x < width; x += 1) {
    const hasShip = position !== null && samePlace(position, x, y);
    cells.push(
      <ChartCell
        key={x}
        x={x}
        y={y}
        kind={kindAt(board, x, y)}
        hasShip={hasShip}
        isCollected={isCollectedAt(board, collected, x, y)}
        bump={hasShip ? bump : null}
        rockSlide={slideAt(board, playSlide, x, y)}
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
    <div id="board" className="board" role="grid" aria-label="Board">
      {rows}
    </div>
  );
}
