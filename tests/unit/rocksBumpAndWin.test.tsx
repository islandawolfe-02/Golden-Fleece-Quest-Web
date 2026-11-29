// Step 14 (plan row 14) and its review fixes: the rocks slide in on a new voyage, the Argo bumps a rock, a collected
// treasure pops, and a winning move made on this page throws gold confetti once. Expected values are literals from the
// plan (section 5) and the API fixtures. jsdom has no canvas, so the confetti library is replaced by a counting double.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import type { Board } from '../../src/api/types';
import { App } from '../../src/App';
import { SeaChart } from '../../src/components/SeaChart';
import { createQueryClient } from '../../src/game/queryClient';
import { bumpCueOf, bumpOffsetOf, isRockAhead } from '../../src/motion/bump';
import { celebrate, makeGoldConfetti } from '../../src/motion/celebrate';
import { shouldPlayRockSlide } from '../../src/motion/rocks';
import { createFakeApi, type FakeAnswer } from '../support/fakeApi';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

// The whole canvas-confetti module is replaced: `create` hands back the same counting function every time.
const confettiDouble = vi.hoisted(() => ({ fire: vi.fn(), create: vi.fn() }));
vi.mock('canvas-confetti', () => ({ default: { create: confettiDouble.create } }));

const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const START: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const MOVED: FakeAnswer = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };
const WON_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won' },
});
const WON: FakeAnswer = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };
const WON_AS_LOADED: FakeAnswer = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};
const STALE: FakeAnswer = {
  status: 412,
  body: JSON.stringify({ code: 'STALE_VERSION', message: 'Changed elsewhere.', requestId: 'req-7' }),
};
const GAME_COMPLETE: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'GAME_COMPLETE', message: 'Done.', requestId: 'req-8' }),
};
const SESSION_AGAIN: FakeAnswer = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
// Another voyage (another id), so loading it draws a new chart.
const OTHER_SESSION: FakeAnswer = {
  status: 200,
  body: REFERENCE_SESSION_JSON.replaceAll('a1b2c3d4e5f60718293a4b5c6d7e8f90', 'b2c3d4e5f60718293a4b5c6d7e8f90a1'),
  headers: { ETag: '"1"' },
};
const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';

function errorWithCode(code: string): ApiRequestError {
  return new ApiRequestError(409, code, 'message', 'req-1', null);
}

function renderApp(answers: FakeAnswer[]): void {
  vi.stubGlobal('fetch', createFakeApi(answers).fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

async function openVoyage(): Promise<void> {
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
}

function chart(isNewVoyage: boolean) {
  return <SeaChart board={REFERENCE_BOARD} position={{ x: 0, y: 0 }} collected={[]} isNewVoyage={isNewVoyage} />;
}

beforeEach(() => {
  confettiDouble.fire.mockReset();
  confettiDouble.create.mockReset();
  confettiDouble.create.mockReturnValue(Object.assign(confettiDouble.fire, { reset: vi.fn() }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('the rocks', () => {
  test('shouldPlayRockSlide is true only for a new voyage', () => {
    expect(shouldPlayRockSlide(true, false)).toBe(true);
    expect(shouldPlayRockSlide(false, false)).toBe(false);
    expect(shouldPlayRockSlide(true, true)).toBe(false);
    expect(shouldPlayRockSlide(false, true)).toBe(false);
  });

  test('the rocks slide in after New game and not after Load session', async () => {
    renderApp([START, OTHER_SESSION]);

    await openVoyage();
    expect(element('.cell.wall').getAttribute('data-rock-slide')).toBe('in');

    fireEvent.change(element('#session-id'), { target: { value: 'b2c3d4e5f60718293a4b5c6d7e8f90a1' } });
    fireEvent.click(element('#load-session'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    expect(element('.cell.wall').getAttribute('data-rock-slide')).toBeNull();
  });

  test('a chart that is already drawn does not slide when isNewVoyage turns true, and keeps its rocks when it turns false', () => {
    const first = render(chart(false));
    first.rerender(chart(true));
    expect(first.container.querySelector('.cell.wall')?.getAttribute('data-rock-slide')).toBeNull();
    first.unmount();

    const second = render(chart(true));
    const rock = second.container.querySelector('.cell.wall');
    expect(rock?.getAttribute('data-rock-slide')).toBe('in');
    second.rerender(chart(false));
    expect(second.container.querySelector('.cell.wall')).toBe(rock);
  });
});

describe('the bump', () => {
  test('bump direction is set only on ILLEGAL_ACTION', () => {
    expect(bumpCueOf(errorWithCode('ILLEGAL_ACTION'), 'east', 'key-1', true)).toEqual({ direction: 'east', key: 'key-1' });
    expect(bumpCueOf(errorWithCode('STALE_VERSION'), 'east', 'key-1', true)).toBeNull();
    expect(bumpCueOf(errorWithCode('NETWORK_ERROR'), 'east', 'key-1', true)).toBeNull();
    expect(bumpCueOf(new Error('not an API error'), 'east', 'key-1', true)).toBeNull();
  });

  test('no bump at the edge of the board: the nudge is toward a rock only', () => {
    expect(bumpCueOf(errorWithCode('ILLEGAL_ACTION'), 'north', 'key-1', false)).toBeNull();
  });

  test('a rock is ahead only when the target square is a wall on the board the page holds', () => {
    // The reference board has its one wall at (1,1).
    expect(isRockAhead(REFERENCE_BOARD, { x: 1, y: 0 }, 'south')).toBe(true);
    expect(isRockAhead(REFERENCE_BOARD, { x: 0, y: 0 }, 'north')).toBe(false); // the edge
    expect(isRockAhead(REFERENCE_BOARD, { x: 0, y: 0 }, 'east')).toBe(false); // open sea
    expect(isRockAhead(null, { x: 1, y: 0 }, 'south')).toBe(false);
    expect(isRockAhead(REFERENCE_BOARD, null, 'south')).toBe(false);
  });

  test('the nudge goes 6 px toward the direction', () => {
    expect(bumpOffsetOf('east')).toEqual({ x: 6, y: 0 });
    expect(bumpOffsetOf('west')).toEqual({ x: -6, y: 0 });
    expect(bumpOffsetOf('north')).toEqual({ x: 0, y: -6 });
    expect(bumpOffsetOf('south')).toEqual({ x: 0, y: 6 });
  });

  test('a blocked move marks the Argo with the direction, and the next move clears it', async () => {
    renderApp([START, MOVED, ILLEGAL, MOVED]);
    await openVoyage();
    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));

    fireEvent.click(element('[data-direction="south"]')); // the rock at (1,1)
    await waitFor(() => expect(element('#error').textContent).toContain('ILLEGAL_ACTION'));
    expect(element('[data-bump]').getAttribute('data-bump')).toBe('south');

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(document.querySelector('[data-bump]')).toBeNull());
  });

  test('a blocked move at the edge shows the error but no bump', async () => {
    renderApp([START, ILLEGAL]);
    await openVoyage();

    fireEvent.click(element('[data-direction="north"]'));
    await waitFor(() => expect(element('#error').textContent).toContain('ILLEGAL_ACTION'));

    expect(document.querySelector('[data-bump]')).toBeNull();
  });

  test('another error code leaves no bump', async () => {
    renderApp([START, STALE, SESSION_AGAIN]);
    await openVoyage();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('#error').textContent).toContain('STALE_VERSION'));

    expect(document.querySelector('[data-bump]')).toBeNull();
  });
});

describe('the treasure', () => {
  test('a collected treasure shows its check inside the pop wrapper, an uncollected one does not', () => {
    const collected = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 0, y: 0 }} collected={['t1']} />);
    expect(collected.container.querySelector('.treasure-check')?.textContent).toBe('✓');
    collected.unmount();

    const notYet = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 0, y: 0 }} collected={[]} />);
    expect(notYet.container.querySelector('.treasure-check')).toBeNull();
  });
});

describe('celebrate', () => {
  test('celebrate does nothing when reduced', () => {
    const fire = vi.fn();

    const didFire = celebrate(true, fire);

    expect(didFire).toBe(false);
    expect(fire).not.toHaveBeenCalled();
  });

  test('celebrate throws gold only, once, when motion is allowed', () => {
    const fire = vi.fn();

    const didFire = celebrate(false, fire);

    expect(didFire).toBe(true);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(fire).toHaveBeenCalledWith(
      expect.objectContaining({ colors: ['#E6B530', '#F2CF63', '#B8860B'], disableForReducedMotion: true }),
    );
  });

  test('confetti is called with useWorker off, on our own hidden canvas, made only when the first win fires', () => {
    const fire = Object.assign(vi.fn(), { reset: vi.fn() });
    const create = vi.fn().mockReturnValue(fire);

    const cannon = makeGoldConfetti(create);
    expect(create).not.toHaveBeenCalled();
    expect(document.querySelector('canvas')).toBeNull();

    cannon.fire({ particleCount: 1 });
    cannon.fire({ particleCount: 2 });

    const canvas = document.querySelector('canvas');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(canvas, { resize: true, useWorker: false });
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
    expect(canvas?.className).toBe('confetti-canvas');
    expect(fire).toHaveBeenCalledTimes(2);
    cannon.remove();
  });

  test('remove resets the confetti and takes its canvas away, so nothing lingers after an unmount', () => {
    const fire = Object.assign(vi.fn(), { reset: vi.fn() });
    const cannon = makeGoldConfetti(vi.fn().mockReturnValue(fire));
    cannon.fire({});

    cannon.remove();

    expect(fire.reset).toHaveBeenCalledTimes(1);
    expect(document.querySelector('canvas')).toBeNull();
    cannon.remove(); // twice is harmless
  });
});

describe('the win on screen', () => {
  test('a winning move made on this page throws confetti exactly once, with the worker off', async () => {
    renderApp([START, WON]);
    await openVoyage();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    await waitFor(() => expect(confettiDouble.fire).toHaveBeenCalledTimes(1));
    expect(confettiDouble.create).toHaveBeenCalledTimes(1);
    expect(confettiDouble.create.mock.calls[0]?.[1]).toEqual({ resize: true, useWorker: false });
  });

  test('a win made in another tab, then Load session on the same id, throws no confetti', async () => {
    renderApp([START, WON_AS_LOADED]);
    await openVoyage();

    fireEvent.click(element('#load-session'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    expect(confettiDouble.fire).not.toHaveBeenCalled();
  });

  test('a refetch after GAME_COMPLETE shows the finished voyage and throws no confetti', async () => {
    renderApp([START, GAME_COMPLETE, WON_AS_LOADED]);
    await openVoyage();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    expect(confettiDouble.fire).not.toHaveBeenCalled();
  });

  test('a recovery after STALE_VERSION that shows a won voyage throws no confetti', async () => {
    renderApp([START, STALE, WON_AS_LOADED]);
    await openVoyage();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    expect(confettiDouble.fire).not.toHaveBeenCalled();
  });

  test('loading a session that is already won throws no confetti', async () => {
    renderApp([WON_AS_LOADED]);
    await userEvent.setup().type(element('#session-id'), SESSION_ID);

    await userEvent.setup().click(element('#load-session'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    expect(confettiDouble.fire).not.toHaveBeenCalled();
    expect(confettiDouble.create).not.toHaveBeenCalled();
  });

  test('the won panel holds the Fleece glyph', async () => {
    renderApp([WON_AS_LOADED]);
    await userEvent.setup().type(element('#session-id'), SESSION_ID);
    await userEvent.setup().click(element('#load-session'));

    await waitFor(() => expect(document.querySelector('.panel-won .fleece')).not.toBeNull(), { timeout: 3000 });
  });
});
