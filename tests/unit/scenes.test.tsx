// Row 22: the story (the ship's log narrates), the win scene, and the two lose scenes: out of provisions, and wrecked
// (owner decision D6: on a generated board a move into a rock or off the edge ends the voyage). The server's answer
// is the authority; the page only chooses which words and picture to show.
import { render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Board, GameState } from '../../src/api/types';
import { narrateMove } from '../../src/game/narrate';
import { wreckCauseOf } from '../../src/game/wreck';
import { LostPanel } from '../../src/panels/LostPanel';
import { WonPanel } from '../../src/panels/WonPanel';
import { element, pressPlay, renderApp } from '../support/appScreen';
import { REFERENCE_SESSION_JSON, SEVEN_BY_SEVEN_BOARD } from '../support/sessions';

const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const PLAYING = (x: number, y: number, collected: string[] = [], movesRemaining = 10): GameState => ({
  position: { x, y }, movesRemaining, score: 0, collected, status: 'playing',
});
const END = (status: string, x: number, y: number, movesRemaining: number): GameState => ({
  position: { x, y }, movesRemaining, score: 0, collected: [], status,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the ship\'s log narrates the voyage', () => {
  test('a plain move, a move past the rocks, and a move that takes a treasure', () => {
    expect(narrateMove('south', PLAYING(0, 0), PLAYING(0, 1), SEVEN_BY_SEVEN_BOARD)).toBe('The Argo rows south.');
    expect(narrateMove('east', PLAYING(0, 0), PLAYING(1, 0), REFERENCE_BOARD)).toBe('The Argo rows east past the Clashing Rocks.');
    expect(narrateMove('east', PLAYING(1, 0), PLAYING(2, 0, ['t1']), REFERENCE_BOARD)).toBe('The Argo rows east and takes the Golden Fleece.');
  });

  test('a win, running out of provisions, and a wreck', () => {
    const won = { ...PLAYING(2, 2, ['t1']), status: 'won' };

    expect(narrateMove('south', PLAYING(2, 1, ['t1']), won, REFERENCE_BOARD)).toBe('The Argo rows south and brings the Golden Fleece home to Iolcus.');
    expect(narrateMove('east', PLAYING(1, 0), END('lost', 2, 0, 0), REFERENCE_BOARD)).toBe('The Argo rows east. The provisions are gone.');
    expect(narrateMove('north', PLAYING(0, 0), END('lost', 0, 0, 10), SEVEN_BY_SEVEN_BOARD)).toBe('The Argo rows north and is wrecked.');
  });
});

describe('what wrecked the Argo', () => {
  test('a rock on the next square is the Clashing Rocks, the edge is the edge, and an unknown direction is unknown', () => {
    expect(wreckCauseOf(SEVEN_BY_SEVEN_BOARD, { x: 0, y: 0 }, 'east')).toBe('rocks');
    expect(wreckCauseOf(SEVEN_BY_SEVEN_BOARD, { x: 0, y: 0 }, 'north')).toBe('edge');
    expect(wreckCauseOf(SEVEN_BY_SEVEN_BOARD, { x: 6, y: 3 }, 'east')).toBe('edge');
    expect(wreckCauseOf(SEVEN_BY_SEVEN_BOARD, { x: 0, y: 0 }, null)).toBe('unknown');
  });
});

describe('the lose scenes', () => {
  test('out of provisions: the words, and no wreck picture', () => {
    const { container } = render(<LostPanel board={SEVEN_BY_SEVEN_BOARD} state={END('lost', 5, 6, 0)} lastDirection="east" />);

    expect(container.querySelector('.panel-lost')?.getAttribute('data-scene')).toBe('provisions');
    expect(container.textContent).toContain('The provisions ran out within sight of Iolcus.');
    expect(container.querySelector('.wreck-scene')).toBeNull();
  });

  test('wrecked on the rocks, at the edge, and when the direction is not known', () => {
    const rocks = render(<LostPanel board={SEVEN_BY_SEVEN_BOARD} state={END('lost', 0, 0, 12)} lastDirection="east" />);
    expect(rocks.container.querySelector('.panel-lost')?.getAttribute('data-scene')).toBe('wreck');
    expect(rocks.container.textContent).toContain('The Argo struck the Clashing Rocks.');
    expect(rocks.container.querySelector('svg.wreck-scene')?.getAttribute('aria-hidden')).toBe('true');
    rocks.unmount();

    const edge = render(<LostPanel board={SEVEN_BY_SEVEN_BOARD} state={END('lost', 0, 0, 12)} lastDirection="north" />);
    expect(edge.container.textContent).toContain('The Argo sailed past the edge of the known world.');
    edge.unmount();

    const unknown = render(<LostPanel board={SEVEN_BY_SEVEN_BOARD} state={END('lost', 0, 0, 12)} lastDirection={null} />);
    expect(unknown.container.textContent).toContain('The Argo was wrecked.');
    expect(unknown.container.querySelector('.wreck-flash')).toBeNull();
  });

  test('a wreck made on this page flashes the cracked hull, and the shake and flash are switched off for reduced motion', () => {
    const { container } = render(<LostPanel board={SEVEN_BY_SEVEN_BOARD} state={END('lost', 0, 0, 12)} lastDirection="north" />);
    const css = readFileSync('src/styles/scenes.css', 'utf8');
    const reducedBlock = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));

    expect(container.querySelector('.wreck-flash')?.getAttribute('aria-hidden')).toBe('true');
    expect(reducedBlock).toContain('.wreck-flash');
    expect(reducedBlock).toContain('animation: none');
  });
});

describe('the win scene', () => {
  test('the Fleece glows, the closing line is said, and the numbers are the server\'s', () => {
    const won = { ...PLAYING(2, 2, ['t1'], 2), status: 'won', score: 10 };
    const { container } = render(<WonPanel board={REFERENCE_BOARD} state={won} />);

    expect(container.querySelector('.panel-won .fleece svg.treasure-icon')).not.toBeNull();
    expect(container.textContent).toContain('The Argo brought home the Golden Fleece.');
    expect(container.textContent).toContain('Iolcus cheers as the Argo comes home.');
    expect(container.textContent).toContain('Score 10, 4 days used.');
  });

  test('the summary names the treasures found: the Golden Fleece on the 3 by 3 board', () => {
    const won = { ...PLAYING(2, 2, ['t1'], 2), status: 'won', score: 10 };
    const { container } = render(<WonPanel board={REFERENCE_BOARD} state={won} />);

    expect(container.querySelector('.win-summary')?.textContent).toContain('Treasures found: the Golden Fleece.');
  });

  test('the summary names all three, in board order, and leaves out one the server did not list', () => {
    const all = { ...PLAYING(6, 6, ['t3', 't1', 't2'], 4), status: 'won', score: 30 };
    const twoOnly = { ...PLAYING(6, 6, ['t2', 't1'], 4), status: 'won', score: 20 };

    const first = render(<WonPanel board={SEVEN_BY_SEVEN_BOARD} state={all} />);
    expect(first.container.querySelector('.win-summary')?.textContent).toContain(
      "Treasures found: the Golden Fleece, the Dragon's Tooth and Medea's Charm.",
    );
    first.unmount();

    const second = render(<WonPanel board={SEVEN_BY_SEVEN_BOARD} state={twoOnly} />);
    expect(second.container.querySelector('.win-summary')?.textContent).toContain("Treasures found: the Golden Fleece and the Dragon's Tooth.");
  });

  test('the Fleece rises over the Iolcus lighthouse: one hidden picture, with a still frame for reduced motion', () => {
    const won = { ...PLAYING(2, 2, ['t1'], 2), status: 'won', score: 10 };
    const { container } = render(<WonPanel board={REFERENCE_BOARD} state={won} />);
    const scene = container.querySelector('.win-scene');

    expect(scene?.getAttribute('aria-hidden')).toBe('true');
    expect(scene?.querySelector('svg.lighthouse')).not.toBeNull();
    expect(scene?.querySelector('.fleece svg.treasure-icon[data-treasure="fleece"]')).not.toBeNull();
    expect(container.querySelector('.panel-won .fleece')).not.toBeNull();
  });
});

describe('a wreck on the page', () => {
  test('North from the start on a generated board: the server says lost, and the wreck scene and the log say why', async () => {
    const base = JSON.parse(REFERENCE_SESSION_JSON) as object;
    const playing = { position: { x: 0, y: 0 }, movesRemaining: 22, score: 0, collected: [], status: 'playing' };
    const start = { ...base, board: SEVEN_BY_SEVEN_BOARD, state: playing };
    const wrecked = { ...start, state: { ...playing, status: 'lost' } };
    renderApp([
      { status: 201, body: JSON.stringify(start), headers: { ETag: '"1"' } },
      { status: 200, body: JSON.stringify(wrecked), headers: { ETag: '"2"' } },
    ]);
    const user = await pressPlay();

    await user.click(element('[data-direction="north"]'));

    await waitFor(() => expect(element('main').getAttribute('data-phase')).toBe('lost'));
    await waitFor(() => expect(document.querySelector('.panel-lost')).not.toBeNull(), { timeout: 3000 });
    expect(element('.panel-lost').textContent).toContain('The Argo sailed past the edge of the known world.');
    expect(element('main').getAttribute('data-wreck')).toBe('fresh');
    expect([...document.querySelectorAll('.ships-log li')].map((line) => line.textContent)).toEqual(['Day 0: The Argo rows north and is wrecked.']);
  });
});
