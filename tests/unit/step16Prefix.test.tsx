// Step 16 pre-fix (plan 3.4, row 404): a NOT_FOUND answer to a MOVE forgets the stored session id and shows the
// same note as the resume path. Any other refusal keeps the stored id.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { createFakeApi, type FakeAnswer } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const START: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const NOT_FOUND: FakeAnswer = {
  status: 404,
  body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such session.', requestId: 'req-404' }),
};
const ILLEGAL: FakeAnswer = {
  status: 409,
  body: JSON.stringify({ code: 'ILLEGAL_ACTION', message: 'That way is blocked.', requestId: 'req-4f2a' }),
};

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

async function startAndMoveEast(): Promise<void> {
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  fireEvent.click(element('[data-direction="east"]'));
  await waitFor(() => expect(element('#error').textContent).not.toBe(''));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a move on a session the server does not know', () => {
  test('NOT_FOUND on a move forgets the stored id and shows the resume note', async () => {
    renderApp([START, NOT_FOUND]);

    await startAndMoveEast();

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(element('.resume-note').textContent).toContain('was forgotten');
    expect(element('#error').textContent).toContain('NOT_FOUND');
  });

  test('ILLEGAL_ACTION on a move keeps the stored id and shows no note', async () => {
    renderApp([START, ILLEGAL]);

    await startAndMoveEast();

    expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
    expect(document.querySelector('.resume-note')).toBeNull();
  });
});
