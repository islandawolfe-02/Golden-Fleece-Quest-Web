// Row 23 (owner decision D5): fog of war. Display only: the server never hears about it. Unexplored squares are covered by
// mist; every square within one step (up, down, sideways and diagonally) of a square the Argo has stood on is revealed;
// Iolcus is always in sight. The revealed squares are saved per session in localStorage and read back as untrusted input.
import { render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Board } from '../../src/api/types';
import { SeaChart } from '../../src/components/SeaChart';
import { loadVisited, revealedFrom, visitedKey } from '../../src/game/fog';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { element, pressPlay, renderApp, resumeSavedVoyage } from '../support/appScreen';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON, SEVEN_BY_SEVEN_BOARD } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };

function cellAt(container: ParentNode, x: number, y: number): HTMLElement {
  const found = container.querySelector<HTMLElement>(`.cell[data-x="${x}"][data-y="${y}"]`);
  if (found === null) {
    throw new Error(`no cell at ${x},${y}`);
  }
  return found;
}

const isFogged = (container: ParentNode, x: number, y: number): boolean => cellAt(container, x, y).classList.contains('fogged');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('which squares are in sight', () => {
  test('every square within one step of where the Argo stands, and Iolcus', () => {
    const seen = revealedFrom(SEVEN_BY_SEVEN_BOARD, [], { x: 0, y: 0 });

    expect([...seen].sort()).toEqual(['0,0', '0,1', '1,0', '1,1', '6,6']);
  });

  test('every square the Argo has stood on counts, not only the latest', () => {
    const seen = revealedFrom(SEVEN_BY_SEVEN_BOARD, [{ x: 0, y: 0 }, { x: 0, y: 1 }], { x: 0, y: 2 });

    for (const place of ['0,0', '1,0', '1,1', '0,3', '1,3', '1,2', '6,6']) {
      expect(seen.has(place), place).toBe(true);
    }
    expect(seen.has('2,0')).toBe(false);
    expect(seen.has('2,3')).toBe(false);
  });

  test('squares off the board are never listed', () => {
    const seen = revealedFrom(REFERENCE_BOARD, [], { x: 0, y: 0 });

    expect([...seen].every((place) => !place.includes('-'))).toBe(true);
  });
});

describe('reading the saved squares back (untrusted input)', () => {
  test('a good value is read', () => {
    localStorage.setItem(visitedKey(SESSION_ID), JSON.stringify([{ x: 0, y: 0 }, { x: 1, y: 0 }]));

    expect(loadVisited(SESSION_ID)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });

  test.each([
    ['text that is not JSON', 'this is {not json'],
    ['something that is not a list', '{"x":1,"y":2}'],
    ['an entry with a word for a number', JSON.stringify([{ x: 'a', y: 1 }])],
    ['an entry off any board', JSON.stringify([{ x: -1, y: 0 }])],
    ['an entry with a fraction', JSON.stringify([{ x: 0.5, y: 0 }])],
    ['a list far longer than any board', JSON.stringify(Array.from({ length: 500 }, () => ({ x: 0, y: 0 })))],
  ])('%s gives an empty list', (_name, saved) => {
    localStorage.setItem(visitedKey(SESSION_ID), saved);

    expect(loadVisited(SESSION_ID)).toEqual([]);
  });

  test('nothing saved gives an empty list', () => {
    expect(loadVisited(SESSION_ID)).toEqual([]);
  });
});

describe('the chart under fog', () => {
  test('an unexplored square is covered, named Unexplored waters, and shows nothing of what is under it', () => {
    const revealed = revealedFrom(REFERENCE_BOARD, [], { x: 0, y: 0 });
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 0, y: 0 }} collected={[]} revealed={revealed} />);

    const treasure = cellAt(container, 2, 0);
    expect(isFogged(container, 2, 0)).toBe(true);
    expect(treasure.getAttribute('aria-label')).toBe('Row 1, column 3: Unexplored waters');
    expect(treasure.querySelector('svg')).toBeNull();
    expect(treasure.classList.contains('wall')).toBe(false);
  });

  test('the squares next to the Argo and Iolcus are in sight, on the 3 by 3 board too', () => {
    const revealed = revealedFrom(REFERENCE_BOARD, [], { x: 0, y: 0 });
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 0, y: 0 }} collected={[]} revealed={revealed} />);

    expect(isFogged(container, 1, 0)).toBe(false);
    expect(isFogged(container, 1, 1)).toBe(false);
    expect(cellAt(container, 1, 1).classList.contains('wall')).toBe(true);
    expect(cellAt(container, 2, 2).querySelector('svg.lighthouse')).not.toBeNull();
    expect(container.querySelectorAll('.fogged')).toHaveLength(4);
  });

  test('without a revealed set there is no fog (a chart drawn on its own)', () => {
    const { container } = render(<SeaChart board={SEVEN_BY_SEVEN_BOARD} position={{ x: 0, y: 0 }} collected={[]} />);

    expect(container.querySelectorAll('.fogged')).toHaveLength(0);
  });

  test('the mist is soft: layered gradients under a blur, with no square border, drifting only when motion is allowed', () => {
    const css = readFileSync('src/styles/fog.css', 'utf8');
    const reducedAt = css.indexOf('@media (prefers-reduced-motion: reduce)');
    const mistRules = css.slice(0, reducedAt);

    expect(mistRules).toContain('.cell.fogged::before');
    expect(mistRules).toContain('blur(');
    expect(mistRules.match(/radial-gradient/g)?.length).toBeGreaterThanOrEqual(3);
    expect(mistRules).toContain('border-color: transparent');
    expect(mistRules).toContain('animation: drift');
    expect(css.slice(reducedAt)).toContain('.cell.fogged::before');
  });

  test('the mist is a still texture when the player asks for less motion', () => {
    const css = readFileSync('src/styles/fog.css', 'utf8');
    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));

    expect(reducedBlock).toContain('.fogged::before');
    expect(reducedBlock).toContain('animation: none');
  });
});

describe('the fog on the page', () => {
  test('sailing lifts the fog, and the squares stood on are saved for the session', async () => {
    renderApp([START, MOVED]);
    const user = await pressPlay();
    expect(isFogged(document, 2, 0)).toBe(true);
    expect(isFogged(document, 1, 0)).toBe(false);

    await user.click(element('[data-direction="east"]'));

    await waitFor(() => expect(isFogged(document, 2, 0)).toBe(false));
    expect(isFogged(document, 2, 1)).toBe(false);
    expect(JSON.parse(localStorage.getItem(visitedKey(SESSION_ID)) ?? '[]')).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }]);
  });

  test('a reload with a corrupt saved value reveals only around where the Argo is', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    localStorage.setItem(visitedKey(SESSION_ID), 'zzz');
    renderApp([{ status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(0,0)'));

    expect(document.querySelectorAll('.fogged')).toHaveLength(4);
  });

  test('a reload brings back the squares stood on before', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    localStorage.setItem(visitedKey(SESSION_ID), JSON.stringify([{ x: 0, y: 0 }, { x: 1, y: 0 }]));
    renderApp([{ status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } }]);
    await resumeSavedVoyage();

    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));

    expect(isFogged(document, 2, 0)).toBe(false);
    expect(isFogged(document, 2, 1)).toBe(false);
    expect(isFogged(document, 0, 2)).toBe(true);
  });
});
