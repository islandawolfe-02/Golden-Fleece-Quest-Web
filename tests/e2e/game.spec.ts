// Our own end-to-end tests (plan row 16): the real page, the Vite dev server and the composed backend.
// Run with: bash tests/e2e/run-e2e-composed.sh success|validation|timeout
// The reference board (3 by 3): start (0,0), wall (1,1), treasure (2,0) worth 10, exit (2,2), 6 moves.
// East = x + 1, South = y + 1.
//
// AUTHORSHIP. The two tests marked "criterion 1" and "criterion 2" are agent-assisted; facilitator approved
// agent-written tests (owner-reported, 2026-11-29); reviewed by the owner. The owner did not write them.
import { expect, test } from '@playwright/test';
import {
  clickMove,
  closePapers,
  moveByApi,
  openPapers,
  REFERENCE_PAGE,
  requestIdOf,
  resumeSavedVoyage,
  startRandomGame,
  startReferenceGame,
  startSessionByApi,
  storedSession,
} from './support';

test.describe('criterion 1: a won game', () => {
  // agent-assisted; facilitator approved agent-written tests (owner-reported, 2026-11-29); reviewed by the owner
  test('completed game: East, East, South, South on reference wins with score 10 and a later GET agrees', async ({ page, request }) => {
    const sessionId = await startReferenceGame(page);

    for (const direction of ['east', 'east', 'south', 'south']) {
      await clickMove(page, direction);
    }

    await expect(page.locator('[data-field="status"]')).toHaveText('won');
    await expect(page.locator('[data-field="score"]')).toHaveText('10');
    await expect(page.locator('[data-field="position"]')).toHaveText('(2,2)');
    const stored = await storedSession(request, sessionId);
    expect(stored.state.status).toBe('won');
    expect(stored.state.score).toBe(10);
    expect(stored.state.position).toEqual({ x: 2, y: 2 });
  });
});

test.describe('criterion 2: refused moves', () => {
  // agent-assisted; facilitator approved agent-written tests (owner-reported, 2026-11-29); reviewed by the owner
  test('a wall move shows ILLEGAL_ACTION and request id and an independent GET is unchanged', async ({ page, request }) => {
    const sessionId = await startReferenceGame(page);
    await clickMove(page, 'east');
    const before = await storedSession(request, sessionId);

    const refusal = await clickMove(page, 'south'); // (1,1) is the wall

    expect(refusal.status()).toBe(409);
    const requestId = requestIdOf(refusal);
    expect(requestId).not.toBe('');
    const shown = await page.locator('#error').innerText();
    expect(shown).toContain('ILLEGAL_ACTION');
    expect(shown.endsWith(`request ${requestId}`)).toBe(true); // the id, and nothing after it
    const after = await storedSession(request, sessionId);
    expect(after.state).toEqual(before.state);
    expect(after.state.position).toEqual({ x: 1, y: 0 });
    expect(after.state.movesRemaining).toBe(5);
  });

  test('a move after the win sent directly with the API is rejected GAME_COMPLETE and the GET is unchanged', async ({ request }) => {
    const { sessionId } = await startSessionByApi(request);
    for (const direction of ['east', 'east', 'south', 'south']) {
      const accepted = await moveByApi(request, sessionId, direction, { 'Idempotency-Key': crypto.randomUUID() });
      expect(accepted.status()).toBe(200);
    }
    const before = await storedSession(request, sessionId);
    expect(before.state.status).toBe('won');

    const late = await moveByApi(request, sessionId, 'west', { 'Idempotency-Key': crypto.randomUUID() });

    expect(late.status()).toBe(409);
    expect(((await late.json()) as { code: string }).code).toBe('GAME_COMPLETE');
    expect(requestIdOf(late)).not.toBe('');
    expect((await storedSession(request, sessionId)).state).toEqual(before.state);
  });
});

test.describe('retries and other tabs', () => {
  test('the same Idempotency-Key sent twice gives one move and an identical body', async ({ request }) => {
    const { sessionId, etag } = await startSessionByApi(request);
    const headers = { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': etag };

    const first = await moveByApi(request, sessionId, 'east', headers);
    const second = await moveByApi(request, sessionId, 'east', headers);

    expect(first.status()).toBe(200);
    expect(second.status()).toBe(200);
    expect(second.headers()['idempotent-replayed']).toBe('true');
    expect(await second.json()).toEqual(await first.json());
    const stored = await storedSession(request, sessionId);
    expect(stored.state.position).toEqual({ x: 1, y: 0 });
    expect(stored.state.movesRemaining).toBe(5);
  });

  test("two tabs: the second tab's move gets 412 and shows the other-tab message", async ({ context, request }) => {
    const first = await context.newPage();
    const sessionId = await startReferenceGame(first);
    const second = await context.newPage();
    await second.goto(REFERENCE_PAGE); // the same browser remembers the saved voyage
    await resumeSavedVoyage(second);
    await expect(second.locator('#session-id')).toHaveValue(sessionId);
    await expect(second.locator('[data-field="position"]')).toHaveText('(0,0)');
    await clickMove(first, 'east');

    const stale = await clickMove(second, 'east');

    expect(stale.status()).toBe(412);
    const shown = await second.locator('#error').innerText();
    expect(shown).toContain('STALE_VERSION');
    expect(shown).toContain('This voyage changed in another tab.');
    expect(shown.endsWith(`request ${requestIdOf(stale)}`)).toBe(true);
    await expect(second.locator('[data-field="position"]')).toHaveText('(1,0)'); // refetched, not replayed
    const stored = await storedSession(request, sessionId);
    expect(stored.state.position).toEqual({ x: 1, y: 0 });
    expect(stored.state.movesRemaining).toBe(5);
  });

  test('reload restores the voyage', async ({ page }) => {
    const sessionId = await startReferenceGame(page);
    await clickMove(page, 'east');

    await page.reload();
    await resumeSavedVoyage(page);

    await expect(page.locator('#session-id')).toHaveValue(sessionId);
    await expect(page.locator('[data-field="position"]')).toHaveText('(1,0)');
    await expect(page.locator('[data-field="movesRemaining"]')).toHaveText('5');
    await expect(page.locator('.log-resumed')).toHaveText('Voyage resumed at day 1');
  });
});

test.describe('criterion 5, the browser half: a failed save', () => {
  test('Fail next save shows SAVE_FAILED and the request id equals the response X-Request-Id and the stored state is unchanged', async ({
    page,
    request,
  }) => {
    const sessionId = await startReferenceGame(page);
    await openPapers(page); // the rehearsal tools sit in the Ship's papers drawer
    await page.check('#fail-next');
    await closePapers(page);

    const failed = await clickMove(page, 'east');

    expect(failed.status()).toBe(500);
    const requestId = requestIdOf(failed);
    expect(requestId).not.toBe('');
    const shown = await page.locator('#error').innerText();
    expect(shown).toContain('SAVE_FAILED');
    expect(shown.endsWith(`request ${requestId}`)).toBe(true); // the id, and nothing after it
    const stored = await storedSession(request, sessionId);
    expect(stored.state.position).toEqual({ x: 0, y: 0 });
    expect(stored.state.movesRemaining).toBe(6);
  });
});

test.describe('owner decision D6: a crash ends the voyage on a generated board', () => {
  // Added 2026-11-29 for the redesign. The start is always (0,0), so North is always the top edge on the 7 by 7 board.
  test('North from the start wrecks the Argo: 200 lost, an independent GET agrees, the wreck scene shows', async ({ page, request }) => {
    const sessionId = await startRandomGame(page);
    const before = await storedSession(request, sessionId);

    const answer = await clickMove(page, 'north');

    expect(answer.status()).toBe(200);
    const stored = await storedSession(request, sessionId);
    expect(stored.state.status).toBe('lost');
    expect(stored.state.position).toEqual(before.state.position);
    expect(stored.state.movesRemaining).toBe(before.state.movesRemaining);
    await expect(page.locator('[data-field="status"]')).toHaveText('lost');
    await expect(page.locator('.panel-lost')).toHaveAttribute('data-scene', 'wreck');
    await expect(page.locator('.panel-lost')).toContainText('The Argo sailed past the edge of the known world.');
    await expect(page.locator('.ships-log li')).toContainText('The Argo rows north and is wrecked.');
  });
});

test.describe('criterion 4: the seer', () => {
  test('the hint comes from the model or the fallback, and the state does not change', async ({ page, request }) => {
    const mode: unknown = test.info().project.metadata['hintMode'];
    const expectedSource = mode === 'success' ? 'model' : 'fallback';
    const sessionId = await startReferenceGame(page);
    await clickMove(page, 'east');
    const before = await storedSession(request, sessionId);

    await page.click('#hint');
    await page.waitForSelector('#busy', { state: 'hidden' });

    await expect(page.locator('#hint-result')).toContainText(`(${expectedSource})`);
    expect((await storedSession(request, sessionId)).state).toEqual(before.state);
    await expect(page.locator('[data-field="position"]')).toHaveText('(1,0)');
  });
});
