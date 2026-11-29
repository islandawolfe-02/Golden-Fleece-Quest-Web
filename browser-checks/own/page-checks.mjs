// Our own browser checks (Chromium via the supplied, pinned Playwright). Not the supplied checker.
//   node browser-checks/own/page-checks.mjs <page url with ?boardId=reference> <hint mode>
//   (run by tests/e2e/run-checker-composed.sh with PAGE_CHECK_SCRIPT)
// Every check runs twice: on the 3x3 reference page (the address the supplied checker uses) and on the real game's
// page, the same address WITHOUT boardId, whose New game is the random 7x7 board (step 15 pre-fix: until then only
// the 3x3 board had ever been looked at).
// Step 12: layout from 320 px wide, 44 px touch targets, the focus ring, the rock icon, nothing failed to load.
// Step 13: with reduced motion emulated nothing is ever transformed and the chart is visible within 300 ms;
// with full motion the same sampler sees the chart unfold (the control, so the check can really see motion).
// Step 14: the rocks slide in only after New game; a blocked move bumps the Argo; a win throws confetti, and with
// reduced motion there is no confetti canvas at all, no rock slide and no bump (the bump and the win need known
// moves, so they run on the reference board only).
// Step 15 pre-fix: keyboard focus lands on the compass after New game and after Load session; the chart fits at 320 px
// even with a classic (always visible) scrollbar; the exiting panel is inert while it leaves.
// Screenshots go to evidence/screenshots/. Exit code: 0 all passed, 1 a check failed.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Playwright is installed only for the supplied checker; borrow that copy instead of installing a second one.
const require = createRequire(new URL('../supplied/package.json', import.meta.url));
const { chromium } = require('playwright');

const [referenceUrl] = process.argv.slice(2);
// fileURLToPath, not .pathname: the repo folder has a space in its path, and .pathname would write "%20" into it.
const SHOTS = fileURLToPath(new URL('../../evidence/screenshots/', import.meta.url));
const NARROW = { width: 320, height: 640 };
const WIDE = { width: 1280, height: 800 };
const TOUCH_TARGET_PX = 44;
const GOLD = 'rgb(230, 181, 48)';
const WINE_DARK = 'rgb(38, 24, 58)';
const SAMPLE_MS = 700;
const VISIBLE_WITHIN_MS = 300;
const PANEL_LEAVES_WITHIN_MS = 1500;
const CONFETTI_APPEARS_WITHIN_MS = 1500;
const QUIET_MS = 1000;
const MINIMUM_CLASSIC_SCROLLBAR_PX = 8;
// The dev server can be slow while another build runs on the same laptop (two runs timed out at the default 30 s).
const SLOW_MACHINE_TIMEOUT_MS = 90000;
// Longer than the panel exit (350 ms), the chart unfold (350 ms), the rock slide (250 ms + 10 x 40 ms + 350 ms) and the morph.
const SETTLE_MS = 2500;
let failures = 0;

// The two pages. The real game is the address without boardId; the reference board is the supplied checker's.
const randomUrl = (() => {
  const address = new URL(referenceUrl);
  address.searchParams.delete('boardId');
  return address.href;
})();
const PAGES = [
  { label: '3x3', url: referenceUrl, cells: 9, walls: 1, knownMoves: true },
  { label: '7x7', url: randomUrl, cells: 49, walls: 10, knownMoves: false },
];

/** A browser context whose waits are long enough for a busy laptop. */
async function openContext(browser, options) {
  const context = await browser.newContext(options);
  context.setDefaultNavigationTimeout(SLOW_MACHINE_TIMEOUT_MS);
  context.setDefaultTimeout(SLOW_MACHINE_TIMEOUT_MS);
  return context;
}

function check(condition, message) {
  console.log(`  ${condition ? 'ok  ' : 'FAIL'} page: ${message}`);
  if (!condition) failures += 1;
}

// Clicks New game and watches every animation frame for SAMPLE_MS: which transforms the chart wrapper and the Argo
// glyphs ever have, and when the new chart (the one holding the rock cell) first reaches full opacity.
async function sampleNewVoyage(page) {
  await page.evaluate((sampleMs) => {
    const start = performance.now();
    window.__motionSamples = new Promise((resolve) => {
      const transforms = new Set();
      let visibleAt = null;
      let shownAt = null;
      function onFrame() {
        const elapsed = performance.now() - start;
        for (const element of document.querySelectorAll('.chart-frame, .argo')) {
          transforms.add(getComputedStyle(element).transform);
        }
        const frame = document.querySelector('.chart-frame');
        const isNewChart = frame !== null && frame.querySelector('.cell.wall') !== null;
        if (shownAt === null && isNewChart) shownAt = elapsed;
        if (visibleAt === null && isNewChart && getComputedStyle(frame).opacity === '1') visibleAt = elapsed;
        if (elapsed < sampleMs) requestAnimationFrame(onFrame);
        else resolve({ transforms: [...transforms], visibleAt, shownAt });
      }
      requestAnimationFrame(onFrame);
    });
  }, SAMPLE_MS);
  await page.click('#new-game');
  return page.evaluate(() => window.__motionSamples);
}

async function playMoves(page, directions) {
  for (const direction of directions) {
    await page.click(`[data-direction="${direction}"]`);
    await page.waitForSelector('#busy', { state: 'hidden' });
  }
}

const canvasCount = (page) => page.evaluate(() => document.querySelectorAll('canvas').length);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

// Step 14, on the reference board straight after New game: the rock slide, the bump, the win and its confetti.
async function rockBumpAndWinChecks(page, label, reducedMotion, knownMoves) {
  const reduced = reducedMotion === 'reduce';
  const slideMark = () => page.getAttribute('.cell.wall', 'data-rock-slide');
  await page.evaluate(() => { window.__firstRock = document.querySelector('.cell.wall'); });
  check((await slideMark()) === (reduced ? null : 'in'), `${label} ${reducedMotion}: the rocks slide in after New game only when motion is allowed`);
  await page.click('#load-session');
  await page.waitForSelector('#busy', { state: 'hidden' });
  // Loading the id that is already open keeps the same chart, so the same rock cells stay and nothing slides again.
  const sameRocks = await page.evaluate(() => document.querySelector('.cell.wall') === window.__firstRock);
  check(sameRocks, `${label} ${reducedMotion}: Load session of the open voyage does not redraw the chart, so the rocks do not slide again`);
  if (!knownMoves) return;

  await playMoves(page, ['east', 'south']); // (1,0), then the rock at (1,1): ILLEGAL_ACTION
  const bump = await page.getAttribute('[data-bump]', 'data-bump', { timeout: 500 }).catch(() => null);
  check(bump === (reduced ? null : 'south'), `${label} ${reducedMotion}: a blocked move bumps the Argo only when motion is allowed (data-bump ${bump})`);

  await playMoves(page, ['east', 'south', 'south']); // (2,0), (2,1), the exit at (2,2): won
  await page.waitForFunction(() => document.querySelector('[data-field="status"]')?.textContent === 'won');
  const canvasSoon = await page.waitForSelector('canvas', { timeout: CONFETTI_APPEARS_WITHIN_MS }).then(() => true, () => false);
  await page.waitForTimeout(QUIET_MS);
  if (reduced) {
    check(!canvasSoon && (await canvasCount(page)) === 0, `${label} reduced motion: no canvas at all after the win (no confetti)`);
  } else {
    check(canvasSoon, `${label} full motion (control): a confetti canvas appears after the win, so the check can see one`);
  }
  await page.screenshot({ path: `${SHOTS}step-15-${label}-${reducedMotion}-won.png` });
}

// After every animation has ended, what a player sees on a voyage: every rock drawn inside the chart, the Argo on its
// square, and nothing left of the harbour. (A first look at the 7 by 7 screenshot was taken mid-animation.)
async function settledBoardChecks(tab, { label, walls }, reducedMotion) {
  await tab.waitForTimeout(SETTLE_MS);
  const seen = await tab.evaluate(() => {
    const boardBox = document.querySelector('#board').getBoundingClientRect();
    const inside = (box) => box.left >= boardBox.left - 1 && box.right <= boardBox.right + 1 && box.top >= boardBox.top - 1 && box.bottom <= boardBox.bottom + 1;
    const rocks = [...document.querySelectorAll('.cell.wall')].map((cell) => {
      const style = getComputedStyle(cell);
      const box = cell.getBoundingClientRect();
      return { opacity: style.opacity, hatch: style.backgroundImage.includes('gradient'), icon: getComputedStyle(cell, '::after').content.includes('▲'), inside: inside(box), size: box.width > 0 && box.height > 0 };
    });
    const player = document.querySelector('.cell.player');
    const glyph = player === null ? null : player.querySelector('.argo');
    const position = document.querySelector('[data-field="position"]').textContent;
    const glyphBox = glyph === null ? null : glyph.getBoundingClientRect();
    const playerBox = player === null ? null : player.getBoundingClientRect();
    return {
      rocks,
      position,
      playerAt: player === null ? null : `(${player.dataset.x},${player.dataset.y})`,
      glyphVisible: glyph !== null && getComputedStyle(glyph).opacity === '1' && glyphBox.width > 0 && glyphBox.left >= playerBox.left - 1 && glyphBox.right <= playerBox.right + 1,
      harbourPanels: document.querySelectorAll('.panel-harbour, .quay').length,
      pageText: document.body.innerText,
    };
  });
  const where = `${label} ${reducedMotion}, settled`;
  const good = seen.rocks.filter((rock) => rock.opacity === '1' && rock.hatch && rock.icon && rock.inside && rock.size);
  check(seen.rocks.length === walls && good.length === walls, `${where}: exactly ${walls} rock cells, all visible with hatch and icon inside the chart (${seen.rocks.length} found, ${good.length} drawn)`);
  check(seen.playerAt === seen.position && seen.glyphVisible, `${where}: the Argo glyph is visible on the square the position names (${seen.position}, cell ${seen.playerAt})`);
  const snapshot = await tab.locator('body').ariaSnapshot();
  check(seen.harbourPanels === 0 && !/waits at the quay|Press Set sail/i.test(seen.pageText) && !/waits at the quay|Press Set sail|Harbour/i.test(snapshot), `${where}: no harbour text in the page or in the accessibility tree`);
  await tab.screenshot({ path: `${SHOTS}step-15-${label}-${reducedMotion}-settled.png` });
}

// The layout checks at one width: no sideways scroll, 44 px targets, the rock icon, the focus ring, clean loading.
async function layoutChecks(browser, { label, url, cells }, name, size) {
  const context = await openContext(browser, { viewport: size });
  const page = await context.newPage();
  const badResponses = [];
  page.on('response', (response) => {
    if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
  });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  const where = `${label}, ${name} px wide`;

  await page.goto(url);
  await page.waitForSelector('.cell');
  check(!(await sideways(page)), `${where}: the harbour has no sideways scroll`);
  await page.screenshot({ path: `${SHOTS}step-15-${label}-${name}-harbour.png` });

  await page.click('#new-game');
  await page.waitForSelector('#busy', { state: 'hidden' });
  await page.waitForSelector('.cell.wall');
  const shown = await page.locator('#board .cell').count();
  check(shown === cells, `${where}: the board shows ${cells} cells (${shown} found)`);
  check(!(await sideways(page)), `${where}: the voyage has no sideways scroll`);
  await page.waitForTimeout(SETTLE_MS); // the voyage screenshot shows the settled board, not a frame of the animation

  const small = await page.evaluate((minimum) => {
    const found = [];
    for (const element of document.querySelectorAll('button, input#session-id, summary, .fail')) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 && (box.width < minimum || box.height < minimum)) {
        found.push(`${element.id || element.textContent} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    return found;
  }, TOUCH_TARGET_PX);
  check(small.length === 0, `${where}: every control is at least 44 x 44 (${small.join('; ') || 'none smaller'})`);

  const rock = await page.evaluate(() => {
    const cell = document.querySelector('.cell.wall');
    return { text: cell.textContent, icon: getComputedStyle(cell, '::after').content };
  });
  check(rock.text === '' && rock.icon.includes('▲'), `${where}: the rock cell has its icon drawn by CSS (text stays empty)`);

  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { width: style.outlineWidth, color: style.outlineColor, shadow: style.boxShadow };
  });
  check(ring.width === '3px' && ring.color === GOLD, `${where}: the focus ring is a 3 px gold outline (${ring.width} ${ring.color})`);
  check(ring.shadow.includes(WINE_DARK) && ring.shadow.includes('2px'), `${where}: the focus ring has a 2 px wine-dark inner ring`);
  await page.screenshot({ path: `${SHOTS}step-15-${label}-${name}-voyage.png` });

  check(badResponses.length === 0, `${where}: nothing failed to load (${badResponses.join('; ') || 'no 4xx or 5xx'})`);
  check(consoleErrors.length === 0, `${where}: no console errors (${consoleErrors.join('; ') || 'none'})`);
  await context.close();
}

// A classic scrollbar takes about 15 px of the width and 100vw still counts it: the chart must not overflow then.
async function scrollbarChecks({ label, url }) {
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  try {
    const context = await openContext(browser, { viewport: NARROW });
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForSelector('.cell');
    await page.click('#new-game');
    await page.waitForSelector('#busy', { state: 'hidden' });
    await page.waitForSelector('.cell.wall');
    const bar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
    check(bar >= MINIMUM_CLASSIC_SCROLLBAR_PX, `${label}, 320 px wide: a classic scrollbar is really shown (${bar} px), so this check means something`);
    check(!(await sideways(page)), `${label}, 320 px wide with a ${bar} px scrollbar: the voyage has no sideways scroll`);
    await page.screenshot({ path: `${SHOTS}step-15-${label}-320-scrollbar-voyage.png` });
    await context.close();
  } finally {
    await browser.close();
  }
}

// After New game by keyboard, and after Load session by keyboard, focus is on the compass (not lost to the page body).
async function focusChecks(browser, { label, url }) {
  const onFirstCompassButton = (page) => page.evaluate(() => document.activeElement?.getAttribute('data-direction') === 'north');
  const context = await openContext(browser, { viewport: WIDE });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.cell');
  await page.focus('#new-game');
  await page.keyboard.press('Enter');
  await page.waitForSelector('main[data-phase="voyage"]');
  await page.waitForSelector('#busy', { state: 'hidden' });
  check(await onFirstCompassButton(page), `${label}: after New game by keyboard, focus is on the first compass button`);
  const sessionId = await page.inputValue('#session-id');
  await context.close();

  // A fresh context has empty storage, so this is a plain Load session from the harbour.
  const second = await openContext(browser, { viewport: WIDE });
  const loadPage = await second.newPage();
  await loadPage.goto(url);
  await loadPage.waitForSelector('.cell');
  await loadPage.fill('#session-id', sessionId);
  await loadPage.focus('#load-session');
  await loadPage.keyboard.press('Enter');
  await loadPage.waitForSelector('main[data-phase="voyage"]');
  await loadPage.waitForSelector('#busy', { state: 'hidden' });
  check(await onFirstCompassButton(loadPage), `${label}: after Load session by keyboard, focus is on the first compass button`);
  await second.close();
}

// The motion checks: reduced motion moves nothing; full motion is seen moving (the control).
async function motionChecks(browser, page) {
  const { label, url, knownMoves } = page;
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const context = await openContext(browser, { viewport: WIDE, reducedMotion });
    const tab = await context.newPage();
    await tab.goto(url);
    await tab.waitForSelector('.cell');
    const { transforms, visibleAt, shownAt } = await sampleNewVoyage(tab);
    // Counted from the frame where the new chart first exists, so the server's answer time (slow on a busy laptop) is not in it.
    const unfoldMs = visibleAt === null || shownAt === null ? null : visibleAt - shownAt;
    const panelLeft = await tab.waitForSelector('.panel-harbour', { state: 'detached', timeout: PANEL_LEAVES_WITHIN_MS }).then(() => true, () => false);
    check(panelLeft, `${label} ${reducedMotion}: the harbour panel finishes its exit and leaves (within ${PANEL_LEAVES_WITHIN_MS} ms)`);
    check((await tab.locator('.panel-voyage').count()) === 1, `${label} ${reducedMotion}: the voyage panel enters after it`);
    await settledBoardChecks(tab, page, reducedMotion);
    const moved = transforms.filter((transform) => transform !== 'none');
    if (reducedMotion === 'reduce') {
      check(moved.length === 0, `${label} reduced motion: no transform ever runs on the chart or the Argo (${moved.join('; ') || 'none'})`);
      check(unfoldMs !== null && unfoldMs <= VISIBLE_WITHIN_MS, `${label} reduced motion: the new chart is fully visible within 300 ms of appearing (${unfoldMs === null ? 'never' : Math.round(unfoldMs)} ms)`);
    } else {
      check(moved.length > 0, `${label} full motion (control): the sampler sees the chart unfold (${moved.length} transforms seen: ${moved.slice(0, 2).join('; ')})`);
    }
    await rockBumpAndWinChecks(tab, label, reducedMotion, knownMoves);
    await context.close();
  }
}

mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
try {
  for (const page of PAGES) {
    for (const [name, size] of [['320', NARROW], ['1280', WIDE]]) {
      await layoutChecks(browser, page, name, size);
    }
    await scrollbarChecks(page);
    await focusChecks(browser, page);
    await motionChecks(browser, page);
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? 'PASS page checks' : `FAILED ${failures} page checks`);
process.exit(failures === 0 ? 0 : 1);
