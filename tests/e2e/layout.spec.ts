// Acceptance for the Play-first layout and loading a saved voyage through its drawer.
import { expect, test } from '@playwright/test';
import { clickMove, moveByApi, openPapers, startReferenceGame, startSessionByApi, storedSession } from './support';

test('a reload waits on the title and keyboard Resume preserves the saved voyage', async ({ page, request, browserName }, testInfo) => {
  const sessionId = await startReferenceGame(page);
  await clickMove(page, 'east');
  const before = await storedSession(request, sessionId);
  let sessionLoads = 0;
  page.on('request', (outgoing) => {
    if (outgoing.url().endsWith(`/api/sessions/${sessionId}`) && outgoing.method() === 'GET') {
      sessionLoads += 1;
    }
  });

  await page.reload();

  await expect(page.locator('.title-screen')).toBeVisible();
  await expect(page.locator('#resume-voyage')).toBeVisible();
  expect(sessionLoads).toBe(0);
  await page.locator('#new-game').focus();
  await page.keyboard.press(browserName === 'webkit' && testInfo.project.metadata.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(page.locator('#resume-voyage')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.title-screen')).toHaveCount(0);
  await expect(page.locator('#session-id')).toHaveValue(sessionId);
  await expect(page.locator('[data-field="position"]')).toHaveText('(1,0)');
  await expect(page.locator('[data-field="movesRemaining"]')).toHaveText('5');
  expect((await storedSession(request, sessionId)).state).toEqual(before.state);
});

test('Play from a returning title creates a new voyage and keeps the previous one on the server', async ({ page, request }) => {
  const sessionId = await startReferenceGame(page);
  await clickMove(page, 'east');
  const before = await storedSession(request, sessionId);

  const newId = await startReferenceGame(page);

  expect(newId).not.toBe(sessionId);
  await expect(page.locator('[data-field="position"]')).toHaveText('(0,0)');
  expect((await storedSession(request, sessionId)).state).toEqual(before.state);
});

test('Load session in Ship\'s papers restores another saved voyage', async ({ page, request }) => {
  const saved = await startSessionByApi(request);
  for (const direction of ['east', 'east', 'south', 'south']) {
    const moved = await moveByApi(request, saved.sessionId, direction, { 'Idempotency-Key': crypto.randomUUID() });
    expect(moved.status()).toBe(200);
  }
  const before = await storedSession(request, saved.sessionId);
  expect(before.state.status).toBe('won');
  const currentId = await startReferenceGame(page);
  expect(currentId).not.toBe(saved.sessionId);
  await expect(page.locator('#papers')).toHaveAttribute('data-open', 'false');
  await expect(page.locator('#load-session')).toBeHidden();

  await openPapers(page);
  await page.fill('#session-id', saved.sessionId);
  const loaded = page.waitForResponse((response) =>
    response.url().endsWith(`/api/sessions/${saved.sessionId}`) && response.request().method() === 'GET');
  await page.click('#load-session');

  expect((await loaded).status()).toBe(200);
  await expect(page.locator('#papers')).toHaveAttribute('data-open', 'false');
  await expect(page.locator('#session-id')).toHaveValue(saved.sessionId);
  await expect(page.locator('[data-field="status"]')).toHaveText('won');
  await expect(page.locator('[data-field="score"]')).toHaveText('10');
  await expect(page.locator('[data-field="position"]')).toHaveText('(2,2)');
  expect((await storedSession(request, saved.sessionId)).state).toEqual(before.state);
});
