// A saved voyage waits for an explicit choice on the title; opening it never creates a replacement session.
import { fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { element, renderApp } from '../support/appScreen';
import { MOVED_SESSION_JSON, REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OTHER_ID = 'b2c3d4e5f60718293a4b5c6d7e8f90a1';
const MOVED = { status: 200, body: MOVED_SESSION_JSON, headers: { ETag: '"2"' } };

afterEach(() => vi.unstubAllGlobals());

test('a saved voyage shows Play and Resume voyage without loading it automatically', async () => {
  localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
  const fake = renderApp([MOVED]);

  const title = within(element('.title-screen'));
  expect(title.getByRole('button', { name: 'Play' })).toBeTruthy();
  expect(title.getByRole('button', { name: 'Resume voyage' })).toBeTruthy();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(fake.requests.filter((request) => request.path.startsWith('/api/sessions'))).toEqual([]);
  expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
});

test('keyboard Resume voyage opens the saved session with its exact saved state', async () => {
  localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
  const fake = renderApp([MOVED]);
  const user = userEvent.setup();

  await user.tab();
  expect(document.activeElement).toBe(element('#new-game'));
  await user.tab();
  expect(document.activeElement).toBe(element('#resume-voyage'));
  await user.keyboard('{Enter}');

  await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
  expect(element('[data-field="movesRemaining"]').textContent).toBe('5');
  expect(element('[data-field="score"]').textContent).toBe('0');
  expect(fake.requests.map((request) => [request.path, request.init.method ?? 'GET'])).toEqual([
    [`/api/sessions/${SESSION_ID}`, 'GET'],
  ]);
  expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(SESSION_ID);
});

test('Play with a saved voyage creates a new session without deleting the old one', async () => {
  localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
  const fake = renderApp([{
    status: 201,
    body: REFERENCE_SESSION_JSON.replaceAll(SESSION_ID, OTHER_ID),
    headers: { ETag: '"1"' },
  }]);

  fireEvent.click(element('#new-game'));

  await waitFor(() => expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBe(OTHER_ID));
  expect(fake.requests.map((request) => [request.path, request.init.method ?? 'GET'])).toEqual([
    ['/api/sessions', 'POST'],
  ]);
});

test('a missing saved voyage removes Resume and keeps Play available', async () => {
  localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
  renderApp([{
    status: 404,
    body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such session.', requestId: 'req-404' }),
  }]);

  fireEvent.click(element('#resume-voyage'));

  await waitFor(() => expect(localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull());
  expect(document.querySelector('#resume-voyage')).toBeNull();
  expect(within(element('.title-screen')).getByRole('button', { name: 'Play' })).toBeTruthy();
});

test('both title choices stay locked while Resume is opening the saved voyage', async () => {
  localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
  const fake = renderApp([MOVED]);

  fireEvent.click(element('#resume-voyage'));
  expect(element('#new-game').getAttribute('aria-disabled')).toBe('true');
  expect(element('#resume-voyage').getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(element('#new-game'));
  fireEvent.click(element('#resume-voyage'));

  await waitFor(() => expect(element('[data-field="position"]').textContent).toBe('(1,0)'));
  expect(fake.requests.map((request) => request.init.method ?? 'GET')).toEqual(['GET']);
});
