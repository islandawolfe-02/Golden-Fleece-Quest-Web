// Parent review of step 7 (pre-fix of step 8): one announcement per failure, advice kept until an open succeeds,
// a three-way open result, ship labels that name the cell, the click-time state for announcements, the opened
// text computed once, a calm preview board, a board-specific id error, and busy that ends on the open's own snapshot.
// Expected texts are literals.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { sessionKey } from '../../src/api/queryKeys';
import { getBoard } from '../../src/api/sessionApi';
import type { ApiRequestError } from '../../src/api/errors';
import type { Board, SessionSnapshot } from '../../src/api/types';
import { App } from '../../src/App';
import { SeaChart } from '../../src/components/SeaChart';
import { createQueryClient } from '../../src/game/queryClient';
import { useBusy } from '../../src/game/useBusy';
import { useMove } from '../../src/game/useMove';
import { useOpenSession } from '../../src/game/useOpenSession';
import { usePreviewBoard } from '../../src/game/usePreviewBoard';
import { startNewVoyage } from '../support/appScreen';
import { createFakeApi, createSecureFake, type FakeAnswer } from '../support/fakeApi';
import { NO_BUSY, SESSION_ID, createSeededClient, wrapperFor } from '../support/hookHarness';
import { REFERENCE_BOARD_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const START: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};
const SERVER_ERROR: FakeAnswer = {
  status: 500,
  body: JSON.stringify({ code: 'SAVE_FAILED', message: 'Could not save.', requestId: 'req-5' }),
};
const ADVICE: FakeAnswer = {
  status: 200,
  body: JSON.stringify({
    hint: { action: { type: 'move', direction: 'east' }, explanation: 'Head east to the treasure.' },
    source: 'model',
    requestId: 'req-9',
  }),
};
const REFERENCE_BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const TREASURE_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 0 }, movesRemaining: 4, score: 10, collected: ['t1'], status: 'playing' },
});

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

function renderApp(answers: (FakeAnswer | 'network-failure')[], client: QueryClient = createQueryClient()): void {
  vi.stubGlobal('fetch', createFakeApi(answers).fetch);
  render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

async function startVoyage(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('1: a failed action is announced once', () => {
  test('a rejected move shows its message in #error only; the status line stays empty', async () => {
    renderApp([START, ILLEGAL]);
    const user = userEvent.setup();
    await startVoyage(user);

    await user.click(element('[data-direction="south"]'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    expect(element('#error').textContent).toContain('That way is blocked.');
    expect(element('#move-status').textContent).toBe('');
  });
});

describe('2: advice goes only when an open succeeds', () => {
  test('a failed New game leaves the advice on screen', async () => {
    renderApp([START, ADVICE, SERVER_ERROR]);
    const user = userEvent.setup();
    await startVoyage(user);
    await user.click(element('#hint'));
    await waitFor(() => expect(element('#hint-result').textContent).toContain('(model)'));
    const adviceText = element('#hint-result').textContent;

    await startNewVoyage();
    await waitFor(() => expect(element('#error').textContent).toContain('SAVE_FAILED'));

    expect(element('#hint-result').textContent).toBe(adviceText);
  });

  test('a successful New game clears the advice', async () => {
    renderApp([START, ADVICE, START]);
    const user = userEvent.setup();
    await startVoyage(user);
    await user.click(element('#hint'));
    await waitFor(() => expect(element('#hint-result').textContent).toContain('(model)'));

    await startNewVoyage();

    await waitFor(() => expect(element('#hint-result').textContent).toBe(''));
  });
});

describe('3: an open says opened, failed or ignored', () => {
  test('a second call in the same tick is ignored, the first opens, a bad answer is failed', async () => {
    vi.stubGlobal('fetch', createFakeApi([START, SERVER_ERROR]).fetch);
    const busy = { beginOpen: vi.fn(), endOpenAt: vi.fn(), end: vi.fn() };
    const { result } = renderHook(() => useOpenSession('reference', busy, vi.fn()), {
      wrapper: wrapperFor(createQueryClient()),
    });

    let both: [string, string] = ['', ''];
    await act(async () => {
      const first = result.current.load('a1b2c3d4e5f60718293a4b5c6d7e8f90');
      const second = result.current.load('a1b2c3d4e5f60718293a4b5c6d7e8f90');
      both = [(await first).outcome, (await second).outcome];
    });
    let third = '';
    await act(async () => {
      third = (await result.current.load('b2')).outcome;
    });

    expect(both).toEqual(['opened', 'ignored']);
    expect(third).toBe('failed');
  });
});

describe('4: the ship label names the cell under it', () => {
  test('on the exit', () => {
    const { container } = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 2, y: 2 }} collected={['t1']} />);

    expect(container.querySelector('.cell[data-x="2"][data-y="2"]')?.getAttribute('aria-label')).toBe(
      'Row 3, column 3: The Argo, at Iolcus',
    );
  });

  test('on a collected treasure and on an uncollected one', () => {
    const done = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 2, y: 0 }} collected={['t1']} />);
    const notYet = render(<SeaChart board={REFERENCE_BOARD} position={{ x: 2, y: 0 }} collected={[]} />);

    expect(done.container.querySelector('.cell[data-x="2"][data-y="0"]')?.getAttribute('aria-label')).toBe(
      'Row 1, column 3: The Argo, on the Golden Fleece, collected',
    );
    expect(notYet.container.querySelector('.cell[data-x="2"][data-y="0"]')?.getAttribute('aria-label')).toBe(
      'Row 1, column 3: The Argo, on the Golden Fleece',
    );
  });
});

describe('5: the move is announced against the state at the click', () => {
  test('a refetch landing while the move is in flight does not hide "Treasure collected"', async () => {
    let answer: (response: FakeAnswer) => void = () => undefined;
    const sent = vi.fn();
    const held = createSecureFake(
      () =>
        new Promise<FakeAnswer>((resolve) => {
          sent();
          answer = resolve;
        }),
    );
    vi.stubGlobal('fetch', held.fetch);
    const client = createSeededClient();
    const { result } = renderHook(() => useMove(SESSION_ID, NO_BUSY), { wrapper: wrapperFor(client) });
    act(() => {
      result.current.move('east', false);
    });
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    // Something else (a refetch) already stored the new state before the move's own answer arrives.
    const landed: SessionSnapshot = { session: JSON.parse(TREASURE_BODY), etag: '"2"' };
    client.setQueryData(sessionKey(SESSION_ID), landed);

    await act(async () => {
      answer({ status: 200, body: TREASURE_BODY, headers: { ETag: '"3"' } });
    });

    await waitFor(() => expect(result.current.announcement).toBe('Moved east to (2,0). Treasure collected. 4 moves left.'));
  });
});

describe('6: "Voyage ready" is worked out once', () => {
  test('a later change in the cached state does not rewrite the opened text', async () => {
    const client = createQueryClient();
    renderApp([START], client);
    await startVoyage(userEvent.setup());
    expect(element('#move-status').textContent).toBe('Voyage ready at (0,0). 6 moves left.');

    act(() => {
      const first = JSON.parse(REFERENCE_SESSION_JSON) as object;
      client.setQueryData(sessionKey(SESSION_ID), {
        session: { ...first, state: { position: { x: 1, y: 0 }, movesRemaining: 5, score: 0, collected: [], status: 'playing' } },
        etag: '"2"',
      });
    });

    expect(element('#move-status').textContent).toBe('Voyage ready at (0,0). 6 moves left.');
  });
});

describe('7: the preview board is read once', () => {
  test('mounting the chart again does not ask the server again, even with the library defaults', async () => {
    const fake = createFakeApi([
      { status: 200, body: REFERENCE_BOARD_JSON },
      { status: 200, body: REFERENCE_BOARD_JSON },
    ]);
    vi.stubGlobal('fetch', fake.fetch);
    const wrapper = wrapperFor(new QueryClient());
    const first = renderHook(() => usePreviewBoard('reference'), { wrapper });
    await waitFor(() => expect(first.result.current).not.toBeNull());
    first.unmount();

    const second = renderHook(() => usePreviewBoard('reference'), { wrapper });
    await waitFor(() => expect(second.result.current).not.toBeNull());

    expect(fake.requests).toHaveLength(1);
  });
});

describe('8: a bad board id has its own error', () => {
  test('getBoard names the board, not the session', async () => {
    const failure = (await getBoard('..', createFakeApi([]).fetch).catch((error: unknown) => error)) as ApiRequestError;

    expect(failure.code).toBe('INVALID_BOARD_ID');
    expect(failure.message).toBe('That board id is not valid.');
  });
});

describe('9: an open ends busy on its own snapshot', () => {
  test('an older refetch landing first does not end busy; the open snapshot does', () => {
    const { result, rerender } = renderHook(({ updatedAt }) => useBusy(updatedAt), { initialProps: { updatedAt: 100 } });
    act(() => result.current.beginOpen());
    act(() => result.current.endOpenAt(200));

    rerender({ updatedAt: 150 });
    expect(result.current.isBusy).toBe(true);
    rerender({ updatedAt: 200 });

    expect(result.current.isBusy).toBe(false);
  });

  test('a snapshot time change alone does not end an open that has not answered', () => {
    const { result, rerender } = renderHook(({ updatedAt }) => useBusy(updatedAt), { initialProps: { updatedAt: 100 } });

    act(() => result.current.beginOpen());
    rerender({ updatedAt: 300 });

    expect(result.current.isBusy).toBe(true);
  });
});
