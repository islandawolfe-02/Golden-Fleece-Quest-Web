// The grid. Same id, role and class names as the supplied page (#board, .cell, .wall, .player, data-x, data-y).
// Rows are role="row" wrappers and cells role="gridcell", which is valid ARIA (the supplied cells sat in the grid directly).
import type { Board, Position } from '../api/types';
import { ChartCell, type CellKind } from './ChartCell';

// Before a voyage there is no board from the server: a blank chart of this size is drawn, decorative only.
const PREVIEW_BOARD_SIZE = 7;

interface SeaChartProps {
  /** null before a voyage. */
  board: Board | null;
  /** null before a voyage. */
  position: Position | null;
  collected: string[];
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

export function SeaChart({ board, position, collected }: SeaChartProps) {
  const width = board?.width ?? PREVIEW_BOARD_SIZE;
  const height = board?.height ?? PREVIEW_BOARD_SIZE;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const cells = [];
    for (let x = 0; x < width; x += 1) {
      cells.push(
        <ChartCell
          key={x}
          x={x}
          y={y}
          kind={kindAt(board, x, y)}
          hasShip={position !== null && samePlace(position, x, y)}
          isCollected={isCollectedAt(board, collected, x, y)}
        />,
      );
    }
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
