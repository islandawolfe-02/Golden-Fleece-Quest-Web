// Row 21: the Argo, the Clashing Rocks, the treasure icons, Pagasae and Iolcus, and the chart's frame. The art is
// decoration: every piece is hidden from screen readers and each cell's own label names what is there.
import { readFileSync } from 'node:fs';
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Board } from '../../src/api/types';
import { SeaChart } from '../../src/components/SeaChart';
import { facingAfter } from '../../src/game/facing';
import { element, pressPlay, renderApp } from '../support/appScreen';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON, SEVEN_BY_SEVEN_BOARD } from '../support/sessions';

const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const SOUTH_BODY = MOVED_SESSION_JSON.replace('"position":{"x":1,"y":0}', '"position":{"x":1,"y":1}');
const AT_ORIGIN = { x: 0, y: 0 };

function cell(container: HTMLElement, x: number, y: number): HTMLElement {
  const found = container.querySelector<HTMLElement>(`.cell[data-x="${x}"][data-y="${y}"]`);
  if (found === null) {
    throw new Error(`no cell at ${x},${y}`);
  }
  return found;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('which way the Argo faces', () => {
  test('it turns to face the direction of travel', () => {
    expect(facingAfter({ x: 0, y: 0 }, { x: 1, y: 0 }, 'north')).toBe('east');
    expect(facingAfter({ x: 1, y: 0 }, { x: 0, y: 0 }, 'east')).toBe('west');
    expect(facingAfter({ x: 0, y: 1 }, { x: 0, y: 0 }, 'east')).toBe('north');
    expect(facingAfter({ x: 0, y: 0 }, { x: 0, y: 1 }, 'east')).toBe('south');
  });

  test('it keeps its heading when the position did not change', () => {
    expect(facingAfter({ x: 2, y: 2 }, { x: 2, y: 2 }, 'west')).toBe('west');
  });
});

describe('the Argo on the chart', () => {
  test('is an original SVG galley, hidden from screen readers, and the cell is named The Argo at Pagasae', () => {
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={AT_ORIGIN} collected={[]} />);

    const ship = cell(container, 0, 0).querySelector('svg.argo-ship');
    expect(ship).not.toBeNull();
    expect(ship?.getAttribute('aria-hidden')).toBe('true');
    expect(ship?.querySelector('.argo-eye')).not.toBeNull();
    expect(ship?.querySelector('.argo-fleece')).not.toBeNull();
    expect(cell(container, 0, 0).getAttribute('aria-label')).toBe('Row 1, column 1: The Argo, at Pagasae');
  });

  test('faces east at the start, and turns after each accepted move, rowing only after a move', async () => {
    renderApp([START, MOVED, { status: 200, body: SOUTH_BODY, headers: { ETag: '"3"' } }]);
    const user = await pressPlay();
    expect(element('.cell .argo-ship').getAttribute('data-facing')).toBe('east');
    expect(element('.cell .argo-ship').hasAttribute('data-rowing')).toBe(false);

    await user.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
    expect(element('.cell .argo-ship').hasAttribute('data-rowing')).toBe(true);

    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    await user.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,1)'));
    expect(element('.cell .argo-ship').getAttribute('data-facing')).toBe('south');
  });
});

describe('the other pieces of the chart', () => {
  test('the Clashing Rocks are an SVG cluster, hidden from screen readers', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={[]} />);

    const rocks = cell(container, 4, 2).querySelector('svg.rocks');
    expect(rocks).not.toBeNull();
    expect(rocks?.getAttribute('aria-hidden')).toBe('true');
  });

  test('the rocks are layered: lit and shaded faces, cracks, spray at the base and a cast shadow', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={[]} />);

    const rocks = cell(container, 4, 2).querySelector('svg.rocks');
    expect(rocks?.querySelectorAll('.rock-lit').length).toBeGreaterThanOrEqual(2);
    expect(rocks?.querySelectorAll('.rock-shade').length).toBeGreaterThanOrEqual(2);
    expect(rocks?.querySelectorAll('.rock-crack').length).toBeGreaterThanOrEqual(1);
    expect(rocks?.querySelectorAll('.rock-spray').length).toBeGreaterThanOrEqual(1);
    expect(rocks?.querySelectorAll('.rock-cast').length).toBe(1);
  });

  test('the treasures are the Fleece, the Dragon\'s Tooth and Medea\'s Charm, in board order', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={['t2']} />);

    expect(cell(container, 6, 0).querySelector('svg.treasure-icon')?.getAttribute('data-treasure')).toBe('fleece');
    expect(cell(container, 0, 3).querySelector('svg.treasure-icon')?.getAttribute('data-treasure')).toBe('tooth');
    expect(cell(container, 4, 5).querySelector('svg.treasure-icon')?.getAttribute('data-treasure')).toBe('charm');
    expect(cell(container, 6, 0).getAttribute('aria-label')).toBe('Row 1, column 7: the Golden Fleece');
    expect(cell(container, 0, 3).getAttribute('aria-label')).toBe("Row 4, column 1: the Dragon's Tooth, collected");
    expect(cell(container, 4, 5).getAttribute('aria-label')).toBe("Row 6, column 5: Medea's Charm");
  });

  test('the reference board has one treasure and it is the Golden Fleece', () => {
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={AT_ORIGIN} collected={[]} />);

    expect(cell(container, 2, 0).querySelector('svg.treasure-icon')?.getAttribute('data-treasure')).toBe('fleece');
  });

  test('Pagasae has a harbour mark and Iolcus a lighthouse, each named in the cell label', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={{ x: 3, y: 3 }} collected={[]} />);

    expect(cell(container, 0, 0).querySelector('svg.harbour-mark')).not.toBeNull();
    expect(cell(container, 0, 0).getAttribute('aria-label')).toBe('Row 1, column 1: Pagasae, the start');
    expect(cell(container, 6, 6).querySelector('svg.lighthouse')).not.toBeNull();
    expect(cell(container, 6, 6).getAttribute('aria-label')).toBe('Row 7, column 7: Iolcus, the exit');
  });

  test('the chart has a meander frame (four strips) and no compass rose, all decorative', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={[]} />);

    expect(container.querySelectorAll('svg.meander')).toHaveLength(4);
    expect(container.querySelectorAll('svg.compass-rose')).toHaveLength(0);
    for (const piece of container.querySelectorAll('svg.meander')) {
      expect(piece.getAttribute('aria-hidden')).toBe('true');
    }
  });

  test('no art piece draws an external picture or font', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={[]} />);

    expect(container.querySelectorAll('image, foreignObject, [href], [src]')).toHaveLength(0);
  });
});

describe('the chart surface', () => {
  test('a parchment grain (an inline noise filter) lies over the chart, hidden and untouchable', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={AT_ORIGIN} collected={[]} />);

    const grain = container.querySelector('svg.chart-grain');

    expect(grain).not.toBeNull();
    expect(grain?.getAttribute('aria-hidden')).toBe('true');
    expect(grain?.querySelector('feTurbulence')).not.toBeNull();
    expect(container.querySelector('#board svg.chart-grain')).toBeNull();
  });

  test('no style file uses a data: or picture url (the CSP allows images only from our own origin)', () => {
    for (const name of ['art.css', 'fog.css', 'layout.css', 'scenes.css', 'theme.css']) {
      const css = readFileSync(`src/styles/${name}`, 'utf8');

      expect(css, name).not.toMatch(/url\(/i);
    }
  });
});
