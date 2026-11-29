// The grid. Same id, role and class names as the supplied page (#board, .cell, .wall, .player, data-x, data-y).
// Rows are role="row" wrappers and cells role="gridcell", which is valid ARIA (the supplied cells sat in the grid directly).
import type { Board, Position } from '../api/types';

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

/** The short text inside one cell (minimal for step 6; the look comes in step 7). */
function cellText(board: Board | null, position: Position | null, collected: string[], x: number, y: number): string {
  if (position !== null && samePlace(position, x, y)) {
    return 'you';
  }
  if (board === null) {
    return '';
  }
  if (board.treasures.some((t) => samePlace(t, x, y) && !collected.includes(t.id))) {
    return 'T';
  }
  return samePlace(board.exit, x, y) ? 'exit' : '';
}

function cellClass(board: Board | null, position: Position | null, x: number, y: number): string {
  if (board?.walls.some((wall) => samePlace(wall, x, y))) {
    return 'cell wall';
  }
  return position !== null && samePlace(position, x, y) ? 'cell player' : 'cell';
}

export function SeaChart({ board, position, collected }: SeaChartProps) {
  const width = board?.width ?? PREVIEW_BOARD_SIZE;
  const height = board?.height ?? PREVIEW_BOARD_SIZE;
  const rows = [];
  for (let y = 0; y < height; y += 1) {
    const cells = [];
    for (let x = 0; x < width; x += 1) {
      cells.push(
        <div key={x} role="gridcell" className={cellClass(board, position, x, y)} data-x={x} data-y={y}>
          {cellText(board, position, collected, x, y)}
        </div>,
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
