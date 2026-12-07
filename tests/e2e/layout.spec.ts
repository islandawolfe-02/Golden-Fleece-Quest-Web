// Acceptance for the Play-first layout and loading a saved voyage through its drawer.
import { expect, test } from '@playwright/test';
import { moveByApi, openPapers, startReferenceGame, startSessionByApi, storedSession } from './support';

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
