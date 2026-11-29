// Step 7: the chart is drawn from the stored board. Expected cell counts, wall places and labels are literals.
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Board } from '../../src/api/types';
import { SeaChart } from '../../src/components/SeaChart';
import { REFERENCE_SESSION_JSON, SEVEN_BY_SEVEN_BOARD } from '../support/sessions';

const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const START = { x: 0, y: 0 };

function cells(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.cell')];
}

function labelAt(container: HTMLElement, x: number, y: number): string | null {
  return container.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`)?.getAttribute('aria-label') ?? null;
}

describe('SeaChart', () => {
  test('chart draws 49 cells for a 7 by 7 board and marks every wall from the envelope', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={START} collected={[]} />);

    expect(cells(container)).toHaveLength(49);
    const wallPlaces = [...container.querySelectorAll('.cell.wall')].map(
      (cell) => `${cell.getAttribute('data-x')},${cell.getAttribute('data-y')}`,
    );
    expect(wallPlaces).toEqual(['1,0', '3,1', '5,1', '2,2', '4,2', '1,4', '5,4', '0,5', '3,5', '5,6']);
  });

  test('chart draws 9 cells for the reference board', () => {
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={START} collected={[]} />);

    expect(cells(container)).toHaveLength(9);
    expect(container.querySelectorAll('.cell.wall')).toHaveLength(1);
  });

  test('a blank 7 by 7 chart shows before a voyage', () => {
    const { container } = render(<SeaChart board={null} position={null} collected={[]} />);

    expect(cells(container)).toHaveLength(49);
    expect(container.querySelectorAll('.cell.wall')).toHaveLength(0);
    expect(container.querySelectorAll('.cell.player')).toHaveLength(0);
  });

  test('cell label says Row 3, column 5: Clashing Rocks for a wall', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={START} collected={[]} />);

    expect(labelAt(container, 4, 2)).toBe('Row 3, column 5: Clashing Rocks');
  });

  test('a treasure cell says collected after it is in collected', () => {
    const before = render(<SeaChart board={REFERENCE_BOARD} position={START} collected={[]} />);
    expect(labelAt(before.container, 2, 0)).toBe('Row 1, column 3: the Golden Fleece');
    before.unmount();

    const after = render(<SeaChart board={REFERENCE_BOARD} position={START} collected={['t1']} />);

    expect(labelAt(after.container, 2, 0)).toBe('Row 1, column 3: the Golden Fleece, collected');
  });

  test('the ship, the exit and open sea each have their own label', () => {
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={START} collected={[]} />);

    expect(labelAt(container, 0, 0)).toBe('Row 1, column 1: The Argo, at Pagasae');
    expect(labelAt(container, 2, 2)).toBe('Row 3, column 3: Iolcus, the exit');
    expect(labelAt(container, 0, 2)).toBe('Row 3, column 1: Open sea');
  });
});
