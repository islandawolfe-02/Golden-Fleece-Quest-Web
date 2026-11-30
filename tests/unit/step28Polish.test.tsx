// Row 28 (UI polish): each fact is shown once, the machine fields and the move announcement stay in the page but out of
// sight, and the seer's answer area is always there so a hint arriving cannot push the controls.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const HIDDEN_CLASS = 'visually-hidden';
const SESSION: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

async function openVoyage() {
  vi.stubGlobal('fetch', createFakeApi([SESSION]).fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  await waitFor(() => expect(document.querySelector('.stage-controls section[class^="panel-"]')).not.toBeNull(), { timeout: 3000 });
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('row 28 polish', () => {
  test('the visible metrics box shows position, score and status; collected and moves remaining stay as hidden fields', async () => {
    await openVoyage();

    const visibleLabels = [...document.querySelectorAll('dl.state dt')].filter((dt) => dt.closest(`.${HIDDEN_CLASS}`) === null).map((dt) => dt.textContent);
    expect(visibleLabels).toEqual(['Position', 'Score', 'Status']);
    expect(element('[data-field="collected"]').closest(`.${HIDDEN_CLASS}`)).not.toBeNull();
    expect(element('[data-field="movesRemaining"]').textContent).toBe('6');
  });

  test('the arrow-key hint sits inside the helm box with the four move buttons', async () => {
    await openVoyage();

    const helm = element('.helm');
    expect(helm.querySelectorAll('[data-direction]').length).toBe(4);
    expect(helm.textContent).toContain('Arrow keys sail.');
  });

  test('the move announcement is hidden from sight but stays a live status region', async () => {
    await openVoyage();

    const status = element('#move-status');
    expect(status.classList.contains(HIDDEN_CLASS)).toBe(true);
    expect(status.getAttribute('role')).toBe('status');
  });

  test('the days of provisions and the treasures each sit in their own box', async () => {
    await openVoyage();

    expect(element('.provisions').classList.contains('boxed')).toBe(true);
    expect(element('.treasures').classList.contains('boxed')).toBe(true);
  });

  test('the seer answer area is visible and reserved before any hint, with its id and live region kept', async () => {
    await openVoyage();

    const result = element('#hint-result');
    expect(result.classList.contains('hint-slot')).toBe(true);
    expect(result.classList.contains(HIDDEN_CLASS)).toBe(false);
    expect(result.getAttribute('aria-live')).toBe('polite');
  });
});
