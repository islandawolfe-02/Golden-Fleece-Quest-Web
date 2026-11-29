// Small helpers for the end-to-end tests: play through the real page, and read the stored session on the side.
import { expect, type APIRequestContext, type APIResponse, type Page, type Response } from '@playwright/test';

export const REFERENCE_PAGE = '/?boardId=reference';

export interface StoredState {
  position: { x: number; y: number };
  movesRemaining: number;
  score: number;
  collected: string[];
  status: string;
}

interface StoredSession {
  sessionId: string;
  state: StoredState;
}

export const RANDOM_PAGE = '/';

/** Opens a page and presses Play on the title. Returns the session id the page holds (it sits in the Ship's papers drawer). */
async function playFrom(page: Page, address: string): Promise<string> {
  await page.goto(address);
  await page.waitForSelector('.title-screen');
  const created = page.waitForResponse((response) => response.url().endsWith('/api/sessions') && response.request().method() === 'POST');
  await page.click('#new-game');
  await created;
  await page.waitForSelector('#busy', { state: 'hidden' });
  await expect(page.locator('[data-field="position"]')).toHaveText('(0,0)');
  await page.waitForSelector('.title-screen', { state: 'detached' }); // the title has finished lifting away
  return page.locator('#session-id').inputValue();
}

/** Opens the reference page (3 by 3) and presses Play. Returns the session id. */
export function startReferenceGame(page: Page): Promise<string> {
  return playFrom(page, REFERENCE_PAGE);
}

/** Opens the real game's page (a random 7 by 7 board) and presses Play. Returns the session id. */
export function startRandomGame(page: Page): Promise<string> {
  return playFrom(page, RANDOM_PAGE);
}

/** Opens the Ship's papers drawer from the menu button (it is closed by default). */
export async function openPapers(page: Page): Promise<void> {
  await page.click('#papers-toggle');
  await expect(page.locator('#papers')).toHaveAttribute('data-open', 'true');
}

/** Closes the drawer with Escape, as a keyboard player would. */
export async function closePapers(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('#papers')).toHaveAttribute('data-open', 'false');
}

/** Clicks one compass button and returns the server's answer to that click. */
export async function clickMove(page: Page, direction: string): Promise<Response> {
  const answer = page.waitForResponse((response) => response.url().endsWith('/actions') && response.request().method() === 'POST');
  await page.click(`[data-direction="${direction}"]`);
  const response = await answer;
  await page.waitForSelector('#busy', { state: 'hidden' });
  return response;
}

/** Presses one key and waits for the server's answer to that move, so a fast loop never drops a key. */
export async function pressMoveKey(page: Page, key: string): Promise<Response> {
  const answer = page.waitForResponse((response) => response.url().endsWith('/actions') && response.request().method() === 'POST');
  await page.keyboard.press(key);
  const response = await answer;
  await page.waitForSelector('#busy', { state: 'hidden' });
  return response;
}

/** What the server stores for the session, read with a plain GET that does not go through the page. */
export async function storedSession(request: APIRequestContext, sessionId: string): Promise<StoredSession> {
  const response = await request.get(`/api/sessions/${sessionId}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as StoredSession;
}

/** Starts a reference session with the API alone. Returns its id and ETag. */
export async function startSessionByApi(request: APIRequestContext): Promise<{ sessionId: string; etag: string }> {
  const response = await request.post('/api/sessions', { data: { boardId: 'reference' } });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as StoredSession;
  return { sessionId: body.sessionId, etag: response.headers()['etag'] ?? '' };
}

/** One move sent with the API alone (no page). */
export function moveByApi(
  request: APIRequestContext,
  sessionId: string,
  direction: string,
  headers: Record<string, string>,
): Promise<APIResponse> {
  return request.post(`/api/sessions/${sessionId}/actions`, { data: { type: 'move', direction }, headers });
}

/** The X-Request-Id header of a page answer, or an empty string. */
export function requestIdOf(response: Response | APIResponse): string {
  return response.headers()['x-request-id'] ?? '';
}
