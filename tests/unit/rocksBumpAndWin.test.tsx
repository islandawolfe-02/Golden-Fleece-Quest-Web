// Step 14 (plan row 14): the rocks slide in on a new voyage, the Argo bumps a rock, a collected treasure pops, and the
// win throws gold confetti once. Expected values are literals from the plan (section 5) and the API fixtures.
// No canvas exists in jsdom, so the confetti library is replaced by a counting double (the seam the plan asks for).
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, renderHook, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiRequestError } from '../../src/api/errors';
import type { Board } from '../../src/api/types';
import { App } from '../../src/App';
import { SeaChart } from '../../src/components/SeaChart';
import { createQueryClient } from '../../src/game/queryClient';
import { bumpCueOf, bumpOffsetOf } from '../../src/motion/bump';
import { shouldPlayRockSlide } from '../../src/motion/rocks';
import { celebrate, makeGoldConfetti, shouldCelebrate } from '../../src/motion/celebrate';
import { useCelebrateOnWin } from '../../src/motion/useCelebrateOnWin';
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
const SESSION_AGAIN: FakeAnswer = { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };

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

beforeEach(() => {
  confettiDouble.fire.mockReset();
  confettiDouble.create.mockReset();
  confettiDouble.create.mockReturnValue(confettiDouble.fire);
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
    renderApp([START, SESSION_AGAIN]);

    await openVoyage();
    expect(element('.cell.wall').getAttribute('data-rock-slide')).toBe('in');

    fireEvent.click(element('#load-session'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));
    expect(element('.cell.wall').getAttribute('data-rock-slide')).toBeNull();
  });
});

describe('the bump', () => {
  test('bump direction is set only on ILLEGAL_ACTION', () => {
    expect(bumpCueOf(errorWithCode('ILLEGAL_ACTION'), 'east', 'key-1')).toEqual({ direction: 'east', key: 'key-1' });
    expect(bumpCueOf(errorWithCode('STALE_VERSION'), 'east', 'key-1')).toBeNull();
    expect(bumpCueOf(errorWithCode('NETWORK_ERROR'), 'east', 'key-1')).toBeNull();
    expect(bumpCueOf(new Error('not an API error'), 'east', 'key-1')).toBeNull();
  });

  test('the nudge goes 6 px toward the direction', () => {
    expect(bumpOffsetOf('east')).toEqual({ x: 6, y: 0 });
    expect(bumpOffsetOf('west')).toEqual({ x: -6, y: 0 });
    expect(bumpOffsetOf('north')).toEqual({ x: 0, y: -6 });
    expect(bumpOffsetOf('south')).toEqual({ x: 0, y: 6 });
  });

  test('a blocked move marks the Argo with the direction, and the next move clears it', async () => {
    renderApp([START, ILLEGAL, MOVED]);
    await openVoyage();

    fireEvent.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('#error').textContent).toContain('ILLEGAL_ACTION'));
    expect(element('[data-bump]').getAttribute('data-bump')).toBe('south');

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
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

  test('confetti is called with useWorker off, and its canvas is made only when the first win fires', () => {
    const fire = vi.fn();
    const create = vi.fn().mockReturnValue(fire);

    const goldConfetti = makeGoldConfetti(create);
    expect(create).not.toHaveBeenCalled();

    goldConfetti({ particleCount: 1 });
    goldConfetti({ particleCount: 2 });

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(undefined, { resize: true, useWorker: false });
    expect(fire).toHaveBeenCalledTimes(2);
  });

  test('shouldCelebrate is true only for playing to won in the same session', () => {
    const playing = { sessionId: 's1', status: 'playing' };
    const won = { sessionId: 's1', status: 'won' };

    expect(shouldCelebrate(playing, won)).toBe(true);
    expect(shouldCelebrate({ sessionId: null, status: null }, won)).toBe(false);
    expect(shouldCelebrate({ sessionId: 's0', status: 'playing' }, won)).toBe(false);
    expect(shouldCelebrate(won, won)).toBe(false);
    expect(shouldCelebrate(playing, { sessionId: 's1', status: 'lost' })).toBe(false);
  });

  test('celebrate fires once per win and not when a won session is loaded', () => {
    const fire = vi.fn();

    const loaded = renderHook(({ id, status }) => useCelebrateOnWin(id, status, fire), {
      initialProps: { id: null as string | null, status: null as string | null },
    });
    loaded.rerender({ id: 's1', status: 'won' }); // a won session opened: no celebration
    expect(fire).toHaveBeenCalledTimes(0);
    loaded.unmount();

    const played = renderHook(({ id, status }) => useCelebrateOnWin(id, status, fire), {
      initialProps: { id: 's2' as string | null, status: 'playing' as string | null },
    });
    played.rerender({ id: 's2', status: 'won' });
    played.rerender({ id: 's2', status: 'won' }); // the same win seen again
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe('the win on screen', () => {
  test('a winning move throws confetti once, with the worker off', async () => {
    renderApp([START, WON]);
    await openVoyage();

    fireEvent.click(element('[data-direction="east"]'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    await waitFor(() => expect(confettiDouble.fire).toHaveBeenCalledTimes(1));
    expect(confettiDouble.create).toHaveBeenCalledWith(undefined, { resize: true, useWorker: false });
  });

  test('loading a session that is already won throws no confetti', async () => {
    renderApp([WON_AS_LOADED]);
    (element('#session-id') as HTMLInputElement).focus();
    await userEvent.setup().type(element('#session-id'), 'a1b2c3d4e5f60718293a4b5c6d7e8f90');

    await userEvent.setup().click(element('#load-session'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));

    expect(confettiDouble.fire).not.toHaveBeenCalled();
    expect(confettiDouble.create).not.toHaveBeenCalled();
  });

  test('the won panel holds the Fleece glyph', async () => {
    renderApp([WON_AS_LOADED]);
    await userEvent.setup().type(element('#session-id'), 'a1b2c3d4e5f60718293a4b5c6d7e8f90');
    await userEvent.setup().click(element('#load-session'));

    await waitFor(() => expect(document.querySelector('.panel-won .fleece')).not.toBeNull(), { timeout: 3000 });
  });
});
