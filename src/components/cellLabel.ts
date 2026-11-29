// The accessible name of a chart square: "Row 3, column 5: Clashing Rocks". Rows and columns count from 1 for people;
// data-x and data-y count from 0. The art is hidden from screen readers, so this label is all they get.
import type { TreasureLook } from '../game/treasureArt';

export type CellKind = 'wall' | 'treasure' | 'exit' | 'start' | 'sea';

export interface CellLabelParts {
  x: number;
  y: number;
  kind: CellKind;
  hasShip: boolean;
  isCollected: boolean;
  /** Only for a treasure square. */
  treasure: TreasureLook | null;
}

const START_NAME = 'Pagasae';
const EXIT_NAME = 'Iolcus';

/** What the ship sits on, so a screen reader still hears about the place or the treasure under it. */
function underShip({ kind, isCollected, treasure }: CellLabelParts): string {
  if (kind === 'exit') {
    return `, at ${EXIT_NAME}`;
  }
  if (kind === 'start') {
    return `, at ${START_NAME}`;
  }
  if (kind === 'treasure' && treasure !== null) {
    return isCollected ? `, on ${treasure.name}, collected` : `, on ${treasure.name}`;
  }
  return '';
}

/** The name of a square with no ship on it. */
function plainName({ kind, isCollected, treasure }: CellLabelParts): string {
  if (kind === 'wall') {
    return 'Clashing Rocks';
  }
  if (kind === 'treasure' && treasure !== null) {
    return isCollected ? `${treasure.name}, collected` : treasure.name;
  }
  if (kind === 'exit') {
    return `${EXIT_NAME}, the exit`;
  }
  return kind === 'start' ? `${START_NAME}, the start` : 'Open sea';
}

export function labelOf(parts: CellLabelParts): string {
  const place = `Row ${parts.y + 1}, column ${parts.x + 1}: `;
  // A rock is never under the ship (the server never lets it be), so a rock keeps its own name.
  if (parts.hasShip && parts.kind !== 'wall') {
    return `${place}The Argo${underShip(parts)}`;
  }
  return `${place}${plainName(parts)}`;
}
