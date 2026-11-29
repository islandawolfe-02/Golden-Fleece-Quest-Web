// One square of the chart. What it is comes from the stored board; where the ship is comes from the confirmed state.
import { ArgoToken } from './ArgoToken';

export type CellKind = 'wall' | 'treasure' | 'exit' | 'sea';

interface ChartCellProps {
  x: number;
  y: number;
  kind: CellKind;
  hasShip: boolean;
  /** Only meaningful for a treasure cell. */
  isCollected: boolean;
}

/** "Row 3, column 5: Clashing Rocks". Rows and columns count from 1 for people; data-x and data-y count from 0. */
function labelOf({ x, y, kind, hasShip, isCollected }: ChartCellProps): string {
  const place = `Row ${y + 1}, column ${x + 1}: `;
  if (kind === 'wall') {
    return `${place}Clashing Rocks`;
  }
  if (hasShip) {
    return `${place}Your ship, the Argo`;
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

function symbolOf(kind: CellKind, isCollected: boolean): string {
  if (kind === 'treasure') {
    return isCollected ? '✓' : 'T';
  }
  return kind === 'exit' ? 'exit' : '';
}

export function ChartCell(props: ChartCellProps) {
  const { x, y, kind, hasShip, isCollected } = props;
  return (
    <div role="gridcell" className={classOf(kind, hasShip)} data-x={x} data-y={y} aria-label={labelOf(props)}>
      {hasShip ? <ArgoToken /> : symbolOf(kind, isCollected)}
    </div>
  );
}
