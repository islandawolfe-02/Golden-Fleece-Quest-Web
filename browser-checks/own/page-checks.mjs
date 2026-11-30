// Our own browser checks (Chromium via the supplied, pinned Playwright). Not the supplied checker.
//   node browser-checks/own/page-checks.mjs <page url with ?boardId=reference> <hint mode>
//   (run by tests/e2e/run-checker-composed.sh with PAGE_CHECK_SCRIPT)
// Rewritten 2026-11-29 for the redesign (rows 20 to 23): a Play-only title, the game screen with the Ship's papers
// drawer, Reset, fog of war, the Argo art and the wreck scene. Every check runs twice: on the 3x3 reference page (the
// address the supplied checker uses) and on the real game's page, the same address WITHOUT boardId (random 7x7).
// Checks: no sideways scroll from 320 px up (also with a classic scrollbar), 44 px targets, the focus ring, nothing
// failing to load, keyboard focus on the compass after Play and after Load session, reduced motion moves nothing,
// full motion is seen moving (the control), the rock slide, the bump, the win and its confetti, the wreck, and the mist.
// Exit code: 0 all passed, 1 a check failed.
import { createRequire } from 'node:module';

// Playwright is installed only for the supplied checker; borrow that copy instead of installing a second one.
const require = createRequire(new URL('../supplied/package.json', import.meta.url));
const { chromium } = require('playwright');

const [referenceUrl] = process.argv.slice(2);
const NARROW = { width: 320, height: 640 };
const WIDE = { width: 1280, height: 800 };
const TOUCH_TARGET_PX = 44;
const GOLD = 'rgb(230, 181, 48)';
const NIGHT_NAVY = 'rgb(11, 27, 51)';
const SAMPLE_MS = 900;
const VISIBLE_WITHIN_MS = 300;
const TITLE_LEAVES_WITHIN_MS = 2000;
const CONFETTI_APPEARS_WITHIN_MS = 1500;
const QUIET_MS = 1000;
const MINIMUM_CLASSIC_SCROLLBAR_PX = 8;
// The dev server can be slow while another build runs on the same laptop (two runs timed out at the default 30 s).
const SLOW_MACHINE_TIMEOUT_MS = 90000;
// Longer than the title lift, the chart unfold, the rock slide and the Argo's glide.
const SETTLE_MS = 2500;
let failures = 0;

const randomUrl = (() => {
  const address = new URL(referenceUrl);
  address.searchParams.delete('boardId');
  return address.href;
})();
const PAGES = [
  { label: '3x3', url: referenceUrl, cells: 9, knownMoves: true },
  { label: '7x7', url: randomUrl, cells: 49, knownMoves: false },
];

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

const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const canvasCount = (page) => page.evaluate(() => document.querySelectorAll('canvas').length);

/** Presses Play and waits until the voyage is on screen, the page is quiet and the title has gone. */
async function play(page) {
  await page.click('#new-game');
  await page.waitForSelector('main[data-phase="voyage"]');
  await page.waitForSelector('#busy', { state: 'hidden' });
  await page.waitForSelector('.title-screen', { state: 'detached' });
}

async function playMoves(page, directions) {
  for (const direction of directions) {
    await page.click(`[data-direction="${direction}"]`);
    await page.waitForSelector('#busy', { state: 'hidden' });
  }
}

// Watches every animation frame for SAMPLE_MS after Play: which transforms the screens and the Argo ever have, and
// when the new chart first reaches full opacity.
async function samplePlay(page) {
  await page.evaluate((sampleMs) => {
    const start = performance.now();
    window.__motionSamples = new Promise((resolve) => {
      const transforms = new Set();
      let visibleAt = null;
      let shownAt = null;
      function onFrame() {
        const elapsed = performance.now() - start;
        for (const element of document.querySelectorAll('.title-screen, .game-screen, .chart-frame, .argo')) {
          transforms.add(getComputedStyle(element).transform);
        }
        const frame = document.querySelector('.chart-frame');
        const isNewChart = frame !== null && frame.querySelector('.cell.player') !== null;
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

// What a player sees once every animation has ended: the right number of squares, the Argo drawn inside its square,
// rocks drawn with their shape and hatch, mist on the unexplored squares, and Iolcus in sight.
async function settledChecks(tab, { label, cells }, reducedMotion) {
  await tab.waitForTimeout(SETTLE_MS);
  const seen = await tab.evaluate(() => {
    const player = document.querySelector('.cell.player');
    const ship = player === null ? null : player.querySelector('svg.argo-ship');
    const shipBox = ship === null ? null : ship.getBoundingClientRect();
    const playerBox = player === null ? null : player.getBoundingClientRect();
    const rock = document.querySelector('.cell.wall');
    const lighthouse = document.querySelector('.cell[data-kind="exit"] svg.lighthouse');
    return {
      cells: document.querySelectorAll('#board .cell').length,
      fogged: document.querySelectorAll('.cell.fogged').length,
      position: document.querySelector('[data-field="position"]').textContent,
      playerAt: player === null ? null : `(${player.dataset.x},${player.dataset.y})`,
      shipInside: shipBox !== null && shipBox.width > 0 && shipBox.left >= playerBox.left - 1 && shipBox.right <= playerBox.right + 1,
      rockHatch: rock === null ? null : getComputedStyle(rock).backgroundImage.includes('gradient') && rock.querySelector('svg.rocks') !== null,
      lighthouse: lighthouse !== null && lighthouse.getBoundingClientRect().width > 0,
      mist: document.querySelector('.cell.fogged') === null ? null : getComputedStyle(document.querySelector('.cell.fogged'), '::before').animationName,
      titleGone: document.querySelector('.title-screen') === null,
    };
  });
  const where = `${label} ${reducedMotion}, settled`;
  check(seen.cells === cells && seen.titleGone, `${where}: the chart has ${cells} squares and the title is gone (${seen.cells})`);
  check(seen.playerAt === seen.position && seen.shipInside, `${where}: the Argo is drawn inside the square the position names (${seen.position}, cell ${seen.playerAt})`);
  // On the random board a rock is not always next to the start, and a rock under mist is not drawn at all.
  check(seen.rockHatch !== false, `${where}: a rock in sight has its hatch and its drawing (${seen.rockHatch === null ? 'none in sight' : 'checked'})`);
  check(seen.lighthouse, `${where}: Iolcus is in sight as a lighthouse`);
  check(seen.fogged > 0 && seen.fogged < cells, `${where}: some squares are under mist and some are in sight (${seen.fogged} of ${cells} covered)`);
  check(seen.mist === (reducedMotion === 'reduce' ? 'none' : 'drift'), `${where}: the mist drifts only when motion is allowed (animation ${seen.mist})`);
}

// The layout checks at one width: no sideways scroll, 44 px targets, the focus ring, clean loading.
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
  await page.waitForSelector('.title-screen');
  check(!(await sideways(page)), `${where}: the title has no sideways scroll`);
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { id: document.activeElement.id, width: style.outlineWidth, color: style.outlineColor, shadow: style.boxShadow };
  });
  check(ring.id === 'new-game', `${where}: the first Tab stop on the title is Play`);
  check(ring.width === '3px' && ring.color === GOLD, `${where}: the focus ring is a 3 px gold outline (${ring.width} ${ring.color})`);
  check(ring.shadow.includes(NIGHT_NAVY) && ring.shadow.includes('2px'), `${where}: the focus ring has a 2 px night-navy inner ring`);

  await play(page);
  const shown = await page.locator('#board .cell').count();
  check(shown === cells, `${where}: the board shows ${cells} squares (${shown} found)`);
  await page.waitForTimeout(SETTLE_MS);
  check(!(await sideways(page)), `${where}: the voyage has no sideways scroll`);
  const small = await page.evaluate((minimum) => {
    const found = [];
    for (const element of document.querySelectorAll('button, input#session-id, .fail')) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 && (box.width < minimum || box.height < minimum)) {
        found.push(`${element.id || element.textContent} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    return found;
  }, TOUCH_TARGET_PX);
  check(small.length === 0, `${where}: every control is at least 44 x 44 (${small.join('; ') || 'none smaller'})`);

  await page.click('#papers-toggle');
  await page.waitForSelector('#papers[data-open="true"]');
  await page.waitForTimeout(SETTLE_MS);
  check(!(await sideways(page)), `${where}: the open Ship's papers drawer has no sideways scroll`);
  check((await page.evaluate(() => document.querySelector('#papers').contains(document.activeElement))), `${where}: focus is inside the open drawer`);
  await page.keyboard.press('Escape');
  check((await page.evaluate(() => document.activeElement.id)) === 'papers-toggle', `${where}: Escape closes the drawer and focus returns to the menu button`);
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
    await page.waitForSelector('.title-screen');
    await play(page);
    await page.waitForTimeout(SETTLE_MS);
    const bar = await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth);
    check(bar >= MINIMUM_CLASSIC_SCROLLBAR_PX, `${label}, 320 px wide: a classic scrollbar is really shown (${bar} px), so this check means something`);
    check(!(await sideways(page)), `${label}, 320 px wide with a ${bar} px scrollbar: the voyage has no sideways scroll`);
    await context.close();
  } finally {
    await browser.close();
  }
}

// After Play by keyboard, and after Load session by keyboard from the open drawer, focus is on the compass.
async function focusChecks(browser, { label, url }) {
  const onFirstCompassButton = (page) => page.evaluate(() => document.activeElement?.getAttribute('data-direction') === 'north');
  const context = await openContext(browser, { viewport: WIDE });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.title-screen');
  await page.focus('#new-game');
  await page.keyboard.press('Enter');
  await page.waitForSelector('main[data-phase="voyage"]');
  await page.waitForSelector('#busy', { state: 'hidden' });
  check(await onFirstCompassButton(page), `${label}: after Play by keyboard, focus is on the first compass button`);
  const sessionId = await page.inputValue('#session-id');

  await page.focus('#papers-toggle');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#papers[data-open="true"]');
  await page.fill('#session-id', sessionId);
  await page.focus('#load-session');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#papers[data-open="false"]');
  await page.waitForSelector('#busy', { state: 'hidden' });
  check(await onFirstCompassButton(page), `${label}: after Load session by keyboard from the drawer, the drawer closes and focus is on the first compass button`);
  await context.close();
}

// Row 28: asking the seer fills #hint-result, and nothing else on the page may move (the board, the move buttons, the seer's
// own box and the panel under it keep their exact position and size).
async function hintLayoutChecks(browser, { label, url }) {
  const context = await openContext(browser, { viewport: WIDE });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForSelector('.title-screen');
  await play(page);
  await page.waitForTimeout(SETTLE_MS);
  const rects = () => page.evaluate(() => {
    const boxOf = (selector) => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(',');
    };
    return ['#board', '[data-direction="north"]', '[data-direction="south"]', '.seer', '#hint', '.panel-voyage'].map(boxOf);
  });
  const before = await rects();
  await page.click('#hint');
  await page.waitForFunction(() => document.querySelector('#hint-result').textContent.trim() !== '', null, { timeout: SLOW_MACHINE_TIMEOUT_MS });
  await page.waitForSelector('#busy', { state: 'hidden' });
  await page.waitForTimeout(SETTLE_MS);
  const after = await rects();
  const moved = before.map((box, index) => `${box} -> ${after[index]}`).filter((change, index) => before[index] !== after[index]);
  check(moved.length === 0, `${label}: a hint arriving moves nothing (the board, the buttons, the seer box, the panel); moved: ${moved.join('; ') || 'none'}`);
  await context.close();
}

// Rocks, the bump, the win and its confetti (reference board, known moves), and the load that does not redraw the chart.
async function rockBumpAndWinChecks(page, label, reducedMotion, knownMoves) {
  const reduced = reducedMotion === 'reduce';
  const rockInSight = (await page.locator('.cell.wall').count()) > 0; // a rock under mist is not drawn, so a random board may show none
  const slideMark = () => page.getAttribute('.cell.wall', 'data-rock-slide');
  await page.evaluate(() => { window.__firstRock = document.querySelector('.cell.wall'); });
  if (rockInSight) {
    check((await slideMark()) === (reduced ? null : 'in'), `${label} ${reducedMotion}: the rocks slide in after Play only when motion is allowed`);
  }
  await page.click('#papers-toggle');
  await page.waitForSelector('#papers[data-open="true"]');
  await page.click('#load-session');
  await page.waitForSelector('#busy', { state: 'hidden' });
  const sameRocks = await page.evaluate(() => document.querySelector('.cell.wall') === window.__firstRock); // both null when no rock is in sight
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
}

// Owner decision D6 on the generated board: North from the start is the top edge, so the Argo is wrecked. The shake
// and the flash are CSS animations that are switched off for reduced motion.
async function wreckChecks(page, label, reducedMotion) {
  await page.click('[data-direction="north"]');
  await page.waitForFunction(() => document.querySelector('main')?.dataset.phase === 'lost');
  await page.waitForSelector('.panel-lost[data-scene="wreck"]');
  await page.waitForSelector('#busy', { state: 'hidden' });
  const animations = await page.evaluate(() => ({
    shake: getComputedStyle(document.querySelector('.chart-art')).animationName,
    flash: getComputedStyle(document.querySelector('.wreck-flash')).animationName,
  }));
  const reduced = reducedMotion === 'reduce';
  check(animations.shake === (reduced ? 'none' : 'shake'), `${label} ${reducedMotion}: the chart shakes on a wreck only when motion is allowed (${animations.shake})`);
  check(animations.flash === (reduced ? 'none' : 'flash'), `${label} ${reducedMotion}: the cracked-hull flash runs only when motion is allowed (${animations.flash})`);
}

// Row 27: the board is tilted only when motion is welcome, and a point at the middle of every square must still hit that
// square (so a tap or a click lands on the right cell in the tilted view).
async function tiltChecks(tab, label, reducedMotion) {
  const result = await tab.evaluate(() => {
    const cells = [...document.querySelectorAll('#board .cell')];
    let misses = 0;
    for (const cell of cells) {
      const box = cell.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (hit === null || hit.closest('.cell') !== cell) misses += 1;
    }
    return { count: cells.length, misses, tilt: getComputedStyle(document.querySelector('.chart-art')).transform };
  });
  const flat = reducedMotion === 'reduce';
  check(flat ? result.tilt === 'none' : result.tilt !== 'none', `${label} ${reducedMotion}: the chart is ${flat ? 'flat (no transform)' : 'tilted'} (${result.tilt})`);
  check(result.count > 0 && result.misses === 0, `${label} ${reducedMotion}: the middle of every square hits that square (${result.misses} of ${result.count} missed)`);
}

// The motion checks: reduced motion moves nothing; full motion is seen moving (the control).
async function motionChecks(browser, page) {
  const { label, url, knownMoves } = page;
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const context = await openContext(browser, { viewport: WIDE, reducedMotion });
    const tab = await context.newPage();
    await tab.goto(url);
    await tab.waitForSelector('.title-screen');
    const { transforms, visibleAt, shownAt } = await samplePlay(tab);
    const unfoldMs = visibleAt === null || shownAt === null ? null : visibleAt - shownAt;
    const titleLeft = await tab.waitForSelector('.title-screen', { state: 'detached', timeout: TITLE_LEAVES_WITHIN_MS }).then(() => true, () => false);
    check(titleLeft, `${label} ${reducedMotion}: the title finishes its exit and leaves (within ${TITLE_LEAVES_WITHIN_MS} ms)`);
    check((await tab.locator('.panel-voyage').count()) === 1, `${label} ${reducedMotion}: the voyage panel enters after it`);
    await settledChecks(tab, page, reducedMotion);
    await tiltChecks(tab, label, reducedMotion);
    const moved = transforms.filter((transform) => transform !== 'none');
    if (reducedMotion === 'reduce') {
      check(moved.length === 0, `${label} reduced motion: no transform ever runs on the title, the screen, the chart or the Argo (${moved.join('; ') || 'none'})`);
      check(unfoldMs !== null && unfoldMs <= VISIBLE_WITHIN_MS, `${label} reduced motion: the new chart is fully visible within 300 ms of appearing (${unfoldMs === null ? 'never' : Math.round(unfoldMs)} ms)`);
    } else {
      check(moved.length > 0, `${label} full motion (control): the sampler sees the screens move (${moved.length} transforms seen: ${moved.slice(0, 2).join('; ')})`);
    }
    await rockBumpAndWinChecks(tab, label, reducedMotion, knownMoves);
    if (!knownMoves) {
      await context.close();
      const second = await openContext(browser, { viewport: WIDE, reducedMotion });
      const wreckTab = await second.newPage();
      await wreckTab.goto(url);
      await wreckTab.waitForSelector('.title-screen');
      await play(wreckTab);
      await wreckChecks(wreckTab, label, reducedMotion);
      await second.close();
    } else {
      await context.close();
    }
  }
}

const browser = await chromium.launch();
try {
  for (const page of PAGES) {
    for (const [name, size] of [['320', NARROW], ['1280', WIDE]]) {
      await layoutChecks(browser, page, name, size);
    }
    await scrollbarChecks(page);
    await focusChecks(browser, page);
    await hintLayoutChecks(browser, page);
    await motionChecks(browser, page);
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? 'PASS page checks' : `FAILED ${failures} page checks`);
process.exit(failures === 0 ? 0 : 1);
