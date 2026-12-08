// The title, the Ship's papers drawer, Reset with its
// confirmation, and an explicit choice to resume after reloading. Expected texts are literals from the brief.
import { fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SESSION_STORAGE_KEY } from '../../src/game/storage';
import { element, pressPlay, renderApp, resumeSavedVoyage } from '../support/appScreen';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const SESSION_ID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const START = { status: 201, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } };
const WON_BODY = JSON.stringify({
  ...JSON.parse(REFERENCE_SESSION_JSON),
  state: { position: { x: 2, y: 2 }, movesRemaining: 2, score: 10, collected: ['t1'], status: 'won' },
});
const WON = { status: 200, body: WON_BODY, headers: { ETag: '"5"' } };
const NOT_FOUND = { status: 404, body: JSON.stringify({ code: 'NOT_FOUND', message: 'No such session.', requestId: 'req-404' }) };
const CONFIRM_QUESTION = 'Abandon this voyage and set out on a new one?';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the title screen', () => {
  test('shows the name and one Play button (#new-game) and nothing else to press', () => {
    renderApp([]);

    const title = element('.title-screen');

    expect(within(title).getByRole('heading', { level: 1, name: 'Golden Fleece Quest' })).toBeTruthy();
    expect(within(title).getAllByRole('button').map((button) => button.textContent)).toEqual(['Play']);
    expect(within(title).getByRole('button', { name: 'Play' }).id).toBe('new-game');
  });

  test('shows the Argo on the horizon as a hidden picture that is not interactive and does not move', () => {
    renderApp([]);

    const argo = element('.title-screen .title-argo');

    expect(argo.getAttribute('aria-hidden')).toBe('true');
    expect(argo.querySelector('svg.argo-ship')).not.toBeNull();
    expect(argo.querySelector('[data-rowing]')).toBeNull();
    expect(argo.querySelectorAll('button, a, [tabindex]').length).toBe(0);
  });

  test('Play starts a voyage and the title leaves', async () => {
    renderApp([START]);

    await pressPlay();

    await waitFor(() => expect(document.querySelector('.title-screen')).toBeNull(), { timeout: 3000 });
    expect(element('[data-field="position"]').textContent).toBe('(0,0)');
  });

  test('a reload with a saved voyage stays on the title with Resume available', () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    renderApp([{ status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);

    expect(document.querySelector('.title-screen')).not.toBeNull();
    expect(element('#resume-voyage').textContent).toBe('Resume voyage');
  });

  test('a saved voyage the server forgot brings the title back', async () => {
    localStorage.setItem(SESSION_STORAGE_KEY, SESSION_ID);
    renderApp([NOT_FOUND]);

    await resumeSavedVoyage();

    await waitFor(() => expect(document.querySelector('.title-screen')).not.toBeNull());
  });
});

describe('the Ships papers drawer', () => {
  test('is closed by default, with the session id, Load session, the log and the rehearsal tools still in the page', () => {
    renderApp([]);

    const toggle = element('#papers-toggle');

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe("Ship's papers");
    expect(element('#papers').hasAttribute('inert')).toBe(true);
    for (const selector of ['#session-id', '#load-session', '.ships-log', '#fail-next']) {
      expect(element('#papers').querySelector(selector)).not.toBeNull();
    }
  });

  test('opens from the menu button as a modal dialog, and Escape closes it and returns the focus', async () => {
    renderApp([START]);
    const user = await pressPlay();

    await user.click(element('#papers-toggle'));

    expect(element('#papers').getAttribute('role')).toBe('dialog');
    expect(element('#papers').getAttribute('aria-modal')).toBe('true');
    expect(element('#papers').hasAttribute('inert')).toBe(false);
    expect(element('#papers-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(element('#papers').contains(document.activeElement)).toBe(true);

    await user.keyboard('{Escape}');

    expect(element('#papers').hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(element('#papers-toggle'));
  });

  test('keeps the focus inside: Tab from the last control goes to the first', async () => {
    renderApp([START]);
    const user = await pressPlay();
    await user.click(element('#papers-toggle'));
    const controls = [...element('#papers').querySelectorAll<HTMLElement>('button, input, summary')];
    const last = controls[controls.length - 1];
    last?.focus();

    await user.tab();

    expect(document.activeElement).toBe(controls[0]);
  });

  test('the arrow keys do not sail while the drawer is open', async () => {
    const fake = renderApp([START]);
    const user = await pressPlay();
    await user.click(element('#papers-toggle'));

    fireEvent.keyDown(window, { key: 'ArrowRight' });

    expect(fake.requests).toHaveLength(1);
  });
});

describe('Reset', () => {
  test('while the voyage is playing it asks first, and Keep sailing sends nothing and returns the focus', async () => {
    const fake = renderApp([START]);
    const user = await pressPlay();

    await user.click(element('#reset-voyage'));

    const dialog = element('#reset-confirm');
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(dialog.textContent).toContain(CONFIRM_QUESTION);
    await user.click(within(dialog).getByRole('button', { name: 'Keep sailing' }));
    expect(document.querySelector('#reset-confirm')).toBeNull();
    expect(document.activeElement).toBe(element('#reset-voyage'));
    expect(fake.requests).toHaveLength(1);
  });

  test('Escape means Keep sailing', async () => {
    const fake = renderApp([START]);
    const user = await pressPlay();
    await user.click(element('#reset-voyage'));

    await user.keyboard('{Escape}');

    expect(document.querySelector('#reset-confirm')).toBeNull();
    expect(document.activeElement).toBe(element('#reset-voyage'));
    expect(fake.requests).toHaveLength(1);
  });

  test('Abandon starts a new voyage on a new board (a second POST to the server)', async () => {
    const fake = renderApp([START, START]);
    const user = await pressPlay();
    await user.click(element('#reset-voyage'));

    await user.click(within(element('#reset-confirm')).getByRole('button', { name: 'Abandon' }));

    await waitFor(() => expect(fake.requests).toHaveLength(2));
    expect(fake.requests[1]?.init.method).toBe('POST');
    expect(document.querySelector('#reset-confirm')).toBeNull();
  });

  test('after a win it starts at once, without asking', async () => {
    const fake = renderApp([WON, START]);
    const user = userEvent.setup();
    await user.click(element('#new-game'));
    await waitFor(() => expect(element('[data-field="status"]').textContent).toBe('won'));
    await waitFor(() => expect(element('#busy').hidden).toBe(true));

    await user.click(element('#reset-voyage'));

    expect(document.querySelector('#reset-confirm')).toBeNull();
    await waitFor(() => expect(fake.requests).toHaveLength(2));
    expect(fake.requests[1]?.init.method).toBe('POST');
  });
});

describe('the words', () => {
  test('the word you appears nowhere in the app source', () => {
    const files = readdirSync('src', { recursive: true }).filter((name) => name.endsWith('.ts') || name.endsWith('.tsx'));
    const offenders = files.filter((name) => /\byou(r|rs|rself)?\b/i.test(readFileSync(`src/${name}`, 'utf8')));

    expect(offenders).toEqual([]);
  });
});

describe('Load session from the drawer', () => {
  test('shuts the drawer as it starts, so the loaded voyage or an error is not hidden behind it', async () => {
    const fake = renderApp([START, { status: 200, body: REFERENCE_SESSION_JSON, headers: { ETag: '"1"' } }]);
    const user = await pressPlay();
    await user.click(element('#papers-toggle'));

    await user.click(element('#load-session'));

    expect(element('#papers').hasAttribute('inert')).toBe(true);
    await waitFor(() => expect(fake.requests).toHaveLength(2));
    expect(fake.requests[1]?.init.method).toBe('GET');
  });
});
