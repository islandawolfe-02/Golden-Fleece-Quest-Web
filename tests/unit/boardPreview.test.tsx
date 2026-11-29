// Step 7: before a voyage, reference mode draws the real reference board from GET /api/boards/reference.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { getBoard } from '../../src/api/sessionApi';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from '../support/fakeApi';
import { REFERENCE_BOARD_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const BOARD: FakeAnswer = { status: 200, body: REFERENCE_BOARD_JSON };
const NOT_FOUND: FakeAnswer = {
  status: 404,
  body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such board.', requestId: 'req-1' }),
};

function renderApp(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('getBoard', () => {
  test('getBoard reads the board with a GET', async () => {
    const fake = createFakeApi([BOARD]);

    const board = await getBoard('reference', fake.fetch);

    expect(fake.requests[0]?.path).toBe('/api/boards/reference');
    expect(fake.requests[0]?.init.method).toBe('GET');
    expect(board.width).toBe(3);
    expect(board.walls).toEqual([{ x: 1, y: 1 }]);
  });
});

describe('the chart before a voyage', () => {
  test('reference mode draws the 9-cell reference board from GET /api/boards/reference', async () => {
    window.history.pushState({}, '', '/?boardId=reference');

    const fake = renderApp([BOARD]);

    await waitFor(() => expect(document.querySelectorAll('.cell')).toHaveLength(9));
    expect(fake.requests[0]?.path).toBe('/api/boards/reference');
    expect(document.querySelectorAll('.cell.wall')).toHaveLength(1);
  });

  test('if the reference board cannot be read the blank 7 by 7 chart stays', async () => {
    window.history.pushState({}, '', '/?boardId=reference');

    const fake = renderApp([NOT_FOUND]);

    await waitFor(() => expect(fake.requests).toHaveLength(1));
    expect(document.querySelectorAll('.cell')).toHaveLength(49);
  });

  test('the random mode asks for no board before a voyage', () => {
    const fake = renderApp([]);

    expect(document.querySelectorAll('.cell')).toHaveLength(49);
    expect(fake.requests).toHaveLength(0);
  });

  test('the board comes from the envelope once a voyage starts', async () => {
    window.history.pushState({}, '', '/?boardId=reference');
    renderApp([BOARD, { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);
    await waitFor(() => expect(document.querySelectorAll('.cell')).toHaveLength(9));

    await userEvent.click(screen.getByRole('button', { name: 'New game' }));

    await waitFor(() => expect(document.querySelector('.cell.player')).not.toBeNull());
    expect(document.querySelectorAll('.cell')).toHaveLength(9);
  });
});
