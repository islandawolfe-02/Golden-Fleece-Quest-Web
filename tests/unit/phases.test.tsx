// Step 8: the page knows its phase from the server's status, and each phase shows its own panel (plan 4.1).
// Expected values are literals: the score 30 and 10 come from the API fixtures, never from the UI.
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App } from '../../src/App';
import { createQueryClient } from '../../src/game/queryClient';
import { phaseOf } from '../../src/game/phase';
import { createFakeApi, type FakeAnswer } from '../support/fakeApi';
import { REFERENCE_SESSION_JSON, SEVEN_BY_SEVEN_BOARD } from '../support/sessions';

function sessionWith(board: object, state: object): FakeAnswer {
  const base: object = JSON.parse(REFERENCE_SESSION_JSON);
  return { status: 201, body: JSON.stringify({ ...base, board, state }), headers: { ETag: '"1"' } };
}

const REFERENCE_BOARD: object = JSON.parse(REFERENCE_SESSION_JSON).board;
const PLAYING_STATE = { position: { x: 0, y: 0 }, movesRemaining: 6, score: 0, collected: [], status: 'playing' };
const WON_RANDOM = sessionWith(SEVEN_BY_SEVEN_BOARD, {
  position: { x: 6, y: 6 }, movesRemaining: 4, score: 30, collected: ['t1', 't2', 't3'], status: 'won',
});
const WON_REFERENCE = sessionWith(REFERENCE_BOARD, {
  position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won',
});
const LOST_REFERENCE = sessionWith(REFERENCE_BOARD, {
  position: { x: 1, y: 0 }, movesRemaining: 0, score: 0, collected: [], status: 'lost',
});

function renderApp(answers: FakeAnswer[]) {
  const fake = createFakeApi(answers);
  vi.stubGlobal('fetch', fake.fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
  return fake;
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (found === null) {
    throw new Error(`no element matches ${selector}`);
  }
  return found;
}

async function openVoyage(answer: FakeAnswer) {
  const fake = renderApp([answer]);
  await userEvent.setup().click(element('#new-game'));
  await waitFor(() => expect(element('#busy').hidden).toBe(true));
  // The empty panel plays its exit (about 350 ms) before the new phase's panel enters (step 13), so wait for the new one.
  await waitFor(() => expect(document.querySelector('.stage-controls section[class^="panel-"]')).not.toBeNull(), { timeout: 3000 });
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('phase', () => {
  test('phase is harbour with no session, voyage while playing, won, lost', async () => {
    const stateWith = (status: string) => ({ ...PLAYING_STATE, status });
    expect(phaseOf(null)).toBe('harbour');
    expect(phaseOf(stateWith('playing'))).toBe('voyage');
    expect(phaseOf(stateWith('won'))).toBe('won');
    expect(phaseOf(stateWith('lost'))).toBe('lost');
  });

  test('the page starts in the harbour and moves to the voyage when New game succeeds', async () => {
    renderApp([sessionWith(REFERENCE_BOARD, PLAYING_STATE)]);
    expect(element('main').getAttribute('data-phase')).toBe('harbour');

    await userEvent.setup().click(element('#new-game'));

    await waitFor(() => expect(element('main').getAttribute('data-phase')).toBe('voyage'));
  });
});

describe('controls', () => {
  test('compass and seer are disabled when not playing', async () => {
    renderApp([]);

    for (const button of document.querySelectorAll('[data-direction], #hint')) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
    }
  });

  test('the UI sends no move after won (button disabled)', async () => {
    const fake = await openVoyage(WON_REFERENCE);

    fireEvent.click(element('[data-direction="east"]'));
    fireEvent.click(element('#hint'));

    expect(element('[data-direction="east"]').getAttribute('aria-disabled')).toBe('true');
    expect(fake.requests).toHaveLength(1);
  });
});

describe('panels', () => {
  test('win panel shows score 30 on the random board', async () => {
    await openVoyage(WON_RANDOM);

    expect(element('main').getAttribute('data-phase')).toBe('won');
    expect(element('.panel-won').textContent).toContain('Score 30');
    expect(element('.panel-won').textContent).toContain('18 days used');
  });

  test('win panel shows score 10 on the reference board (from the server value)', async () => {
    await openVoyage(WON_REFERENCE);

    expect(element('.panel-won').textContent).toContain('Score 10');
    expect(element('.panel-won').textContent).toContain('4 days used');
  });

  test('lost panel shows what happened', async () => {
    await openVoyage(LOST_REFERENCE);

    expect(element('main').getAttribute('data-phase')).toBe('lost');
    expect(element('.panel-lost').textContent).toContain('The provisions ran out within sight of Iolcus.');
    expect(element('[data-field="status"]').textContent).toBe('lost');
  });

  test('the voyage panel shows provisions from the server and treasures from collected, not computed', async () => {
    await openVoyage(
      sessionWith(SEVEN_BY_SEVEN_BOARD, {
        position: { x: 0, y: 3 }, movesRemaining: 17, score: 10, collected: ['t2'], status: 'playing',
      }),
    );

    expect(element('.provisions').textContent).toContain('17 days of provisions');
    const treasures = [...document.querySelectorAll('.treasures li')].map((item) => item.textContent);
    expect(treasures).toEqual([
      'The Golden Fleece: not yet found',
      "The Dragon's Tooth: found",
      "Medea's Charm: not yet found",
    ]);
    expect(document.querySelectorAll('.treasures li svg[data-treasure]').length).toBe(3);
  });

  test('the compass and the seer share one control column, compass first, so there is no left column', async () => {
    await openVoyage(sessionWith(REFERENCE_BOARD, PLAYING_STATE));

    const controls = element('.stage-controls');
    const compass = controls.querySelector('.moves');
    const seer = controls.querySelector('.seer');

    expect(compass).not.toBeNull();
    expect(seer).not.toBeNull();
    expect(compass !== null && seer !== null && Boolean(compass.compareDocumentPosition(seer) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(document.querySelector('.stage-left')).toBeNull();
  });

  test('before a voyage there is no phase panel, only the title', () => {
    renderApp([]);

    expect(document.querySelector('.stage-controls section[class^="panel-"]')).toBeNull();
    expect(screen.queryByText('Score', { selector: '.panel-won *' })).toBeNull();
  });
});
