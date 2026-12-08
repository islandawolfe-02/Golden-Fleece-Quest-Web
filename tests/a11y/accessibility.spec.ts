// Accessibility checks in a real browser (plan row 17): axe on every phase, a keyboard-only playthrough, and no
// sideways scroll at 320 px. Run with: bash tests/e2e/run-e2e-composed.sh success --project=chromium tests/a11y
// (the same composed backend and dev server as the end-to-end tests).
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { clickMove, openPapers, pressMoveKey, REFERENCE_PAGE, startRandomGame, startReferenceGame } from '../e2e/support';

// WCAG 2.2 AA is the target, so the A and AA rule sets of 2.0, 2.1 and 2.2 are checked.
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const BLOCKING_IMPACTS = ['serious', 'critical'];
// Longer than the panel exit, the chart unfold, the rock slide and the win animation (all under 2 s): axe must not
// read a colour while a panel is half transparent.
const SETTLE_MS = 2500;
const NARROW_WIDTH_PX = 320;
const NARROW_HEIGHT_PX = 640;
const REAL_PAGE = '/'; // no boardId: New game makes the random 7 by 7 board

/** One line per serious or critical violation: its rule and the elements it names. */
async function blockingViolations(page: Page): Promise<string[]> {
  await page.waitForTimeout(SETTLE_MS);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations
    .filter((violation) => BLOCKING_IMPACTS.includes(violation.impact ?? ''))
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`);
}

/** Plays the reference board to the end by clicks. East and west cost a move each, so six of them run the provisions out. */
async function sailUntilLost(page: Page): Promise<void> {
  for (const direction of ['east', 'west', 'east', 'west', 'east', 'west']) {
    await clickMove(page, direction);
  }
}

test.describe('axe finds no serious or critical violations', () => {
  test('on the title screen', async ({ page }) => {
    await page.goto(REFERENCE_PAGE);
    await page.waitForSelector('.title-screen');

    expect(await blockingViolations(page)).toEqual([]);
  });

  test('on the returning title with Resume, including a narrow reduced-motion view', async ({ page }) => {
    await startReferenceGame(page);
    await page.setViewportSize({ width: NARROW_WIDTH_PX, height: NARROW_HEIGHT_PX });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();

    await expect(page.locator('#new-game')).toBeVisible();
    await expect(page.locator('#resume-voyage')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await blockingViolations(page)).toEqual([]);
  });

  test('on the voyage', async ({ page }) => {
    await startReferenceGame(page);

    expect(await blockingViolations(page)).toEqual([]);
  });

  test('after a refused move (the error notice is showing)', async ({ page }) => {
    await startReferenceGame(page);
    await clickMove(page, 'north'); // the top edge

    await expect(page.locator('#error')).toContainText('ILLEGAL_ACTION');
    expect(await blockingViolations(page)).toEqual([]);
  });

  test('when the voyage is won', async ({ page }) => {
    await startReferenceGame(page);
    for (const direction of ['east', 'east', 'south', 'south']) {
      await clickMove(page, direction);
    }

    await expect(page.locator('main')).toHaveAttribute('data-phase', 'won');
    expect(await blockingViolations(page)).toEqual([]);
  });

  test('when the voyage is lost', async ({ page }) => {
    await startReferenceGame(page);
    await sailUntilLost(page);

    await expect(page.locator('main')).toHaveAttribute('data-phase', 'lost');
    expect(await blockingViolations(page)).toEqual([]);
  });

  test("with the Ship's papers drawer open", async ({ page }) => {
    await startReferenceGame(page);
    await openPapers(page);

    expect(await blockingViolations(page)).toEqual([]);
  });

  test('with the Reset question open', async ({ page }) => {
    await startReferenceGame(page);
    await page.click('#reset-voyage');
    await expect(page.locator('#reset-confirm')).toBeVisible();

    expect(await blockingViolations(page)).toEqual([]);
  });

  test('when the Argo is wrecked on the 7 by 7 board', async ({ page }) => {
    await startRandomGame(page);
    await clickMove(page, 'north'); // the top edge: a crash on a generated board

    await expect(page.locator('.panel-lost')).toHaveAttribute('data-scene', 'wreck');
    expect(await blockingViolations(page)).toEqual([]);
  });

  test('on the random 7 by 7 board, on the title and on the voyage', async ({ page }) => {
    await page.goto(REAL_PAGE);
    await page.waitForSelector('.title-screen');
    expect(await blockingViolations(page)).toEqual([]);

    await page.click('#new-game');
    await page.waitForSelector('#busy', { state: 'hidden' });
    await expect(page.locator('.cell')).toHaveCount(49);

    expect(await blockingViolations(page)).toEqual([]);
  });
});

test.describe('keyboard only', () => {
  test('a keyboard-only playthrough wins the reference board', async ({ page, browserName }, testInfo) => {
    await page.goto(REFERENCE_PAGE);
    await page.waitForSelector('.title-screen');
    // Mac WebKit uses Option+Tab to reach buttons when system-wide keyboard navigation is off.
    const tabKey = browserName === 'webkit' && testInfo.project.metadata.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
    await page.keyboard.press(tabKey); // the first stop on the title is Play
    await expect(page.locator('#new-game')).toBeFocused();

    const created = page.waitForResponse((response) => response.url().endsWith('/api/sessions') && response.request().method() === 'POST');
    await page.keyboard.press('Enter');
    await created;
    await page.waitForSelector('#busy', { state: 'hidden' });
    await expect(page.locator('[data-direction="north"]')).toBeFocused(); // focus moves to the compass

    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown']) {
      await pressMoveKey(page, key);
    }

    await expect(page.locator('[data-field="status"]')).toHaveText('won');
    await expect(page.locator('[data-field="score"]')).toHaveText('10');
  });
});

test.describe('a narrow screen', () => {
  test.use({ viewport: { width: NARROW_WIDTH_PX, height: NARROW_HEIGHT_PX } });

  async function hasSidewaysScroll(page: Page): Promise<boolean> {
    return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  }

  test('no horizontal scroll at 320 px on the title, on the voyage and after the win', async ({ page }) => {
    await page.goto(REFERENCE_PAGE);
    await page.waitForSelector('.title-screen');
    await page.waitForTimeout(SETTLE_MS);
    expect(await hasSidewaysScroll(page)).toBe(false);

    await page.click('#new-game');
    await page.waitForSelector('#busy', { state: 'hidden' });
    await page.waitForTimeout(SETTLE_MS);
    expect(await hasSidewaysScroll(page)).toBe(false);

    for (const direction of ['east', 'east', 'south', 'south']) {
      await clickMove(page, direction);
    }
    await page.waitForTimeout(SETTLE_MS);
    expect(await hasSidewaysScroll(page)).toBe(false);
  });

  test('no horizontal scroll at 320 px on the 7 by 7 board', async ({ page }) => {
    await page.goto(REAL_PAGE);
    await page.click('#new-game');
    await page.waitForSelector('#busy', { state: 'hidden' });
    await page.waitForTimeout(SETTLE_MS);

    expect(await hasSidewaysScroll(page)).toBe(false);
  });
});
