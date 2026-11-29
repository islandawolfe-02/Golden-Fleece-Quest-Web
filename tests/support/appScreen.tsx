// Shared helpers for the screen tests of the redesign: render the whole App over a fake fetch, and find elements by selector.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer, type FakeApi } from './fakeApi';

export function renderApp(answers: (FakeAnswer | 'network-failure')[]): FakeApi {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return fake;
}

export function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

export function field(name: string): string {
  return element(`[data-field="${name}"]`).textContent ?? '';
}

/** Presses Play and waits until the voyage is on screen and the page is no longer busy. */
export async function pressPlay(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  await user.click(element('#new-game'));
  await waitFor(() => expect(field('status')).not.toBe('-'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  return user;
}
