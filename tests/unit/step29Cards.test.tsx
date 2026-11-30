// Row 29 (card refinement): every box shares one `card` class, the metrics are three label/value groups, and the
// wreck picture is centred in its card.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { createFakeApi, type FakeAnswer } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION: FakeAnswer = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const CARD_SELECTORS = ['.helm', '.seer', '.provisions', '.treasures', 'dl.state'];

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
  await waitFor(() => expect(document.querySelector('.provisions')).not.toBeNull(), { timeout: 3000 });
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('row 29 cards', () => {
  test('the helm, seer, provisions, treasures and metrics boxes all use the one card class', async () => {
    await openVoyage();

    for (const selector of CARD_SELECTORS) {
      expect(element(selector).classList.contains('card'), selector).toBe(true);
    }
  });

  test('the metrics are three groups, each holding one label and one value', async () => {
    await openVoyage();

    const groups = [...document.querySelectorAll('dl.state > .stat')];
    expect(groups.length).toBe(3);
    expect(groups.map((group) => group.querySelector('dt')?.textContent)).toEqual(['Position', 'Score', 'Status']);
    expect(groups.map((group) => group.querySelector('dd')?.textContent)).toEqual(['(0,0)', '0', 'playing']);
  });

  test('the wreck picture is centred in its card', () => {
    const css = readFileSync('src/styles/scenes.css', 'utf8');
    const wreckRule = /\.wreck-art\s*\{[^}]*\}/.exec(css);

    expect(wreckRule?.[0]).toContain('margin: 0 auto');
  });
});
