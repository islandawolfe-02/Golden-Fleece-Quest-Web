/* global process, console, document, fetch, URL */
// Writes the screenshot evidence (plan row 17) for BOTH boards: the 3 by 3 reference board and the random 7 by 7 board.
//   node scripts/capture-evidence.mjs <reference page url, with ?boardId=reference> [hint mode]
//   node scripts/capture-evidence.mjs --check-only <folder>      (only checks that every planned file is there)
// Run it against the composed backend with:
//   PAGE_CHECK_SCRIPT=scripts/capture-evidence.mjs bash tests/e2e/run-checker-composed.sh success
// Every picture is taken after the animations have settled (SETTLE_MS, longer for the confetti of a win), so a
// picture never shows a half-faded panel, a sliding rock or a falling confetti piece.
// The script ends by checking that every planned file exists and is not empty; a missing one is a failure (exit 1).
// Exit codes: 0 all written, 1 a file is missing or a flow failed. The out folder can be changed with CAPTURE_OUT_DIR (tests).
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const BOARDS = ['3x3', '7x7'];
const SHOTS = ['harbour', 'voyage', 'rejection', 'won', 'lost', 'mobile', 'reduced-motion'];
const FILE_PREFIX = 'step-17';
const SETTLE_MS = 2500; // longer than the panel exit, the chart unfold and the rock slide (all under 2 s)
const WIN_SETTLE_MS = 6000; // the confetti burst falls for about 3 s
const SLOW_MACHINE_TIMEOUT_MS = 90000;
const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 320, height: 640 };
const STEP = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };

export function fileNameOf(board, shot) {
  return `${FILE_PREFIX}-${board}-${shot}.png`;
}

/** Every file this script is planned to write. */
export function plannedFiles() {
  return BOARDS.flatMap((board) => SHOTS.map((shot) => fileNameOf(board, shot)));
}

/** The planned files that are missing or empty in a folder. */
export function missingScreenshots(folder) {
  return plannedFiles().filter((name) => !existsSync(join(folder, name)) || statSync(join(folder, name)).size === 0);
}

function reportMissing(folder) {
  const missing = missingScreenshots(folder);
  for (const name of missing) {
    console.log(`  FAIL screenshot missing or empty: ${name}`);
  }
  console.log(missing.length === 0 ? `PASS all ${BOARDS.length * SHOTS.length} screenshots are in ${folder}` : `FAIL ${missing.length} screenshot(s) missing`);
  return missing.length === 0 ? 0 : 1;
}

// The shortest path between two cells on the board, as a list of directions (breadth-first search).
function pathBetween(board, from, to) {
  const walls = new Set(board.walls.map((cell) => `${cell.x},${cell.y}`));
  const seen = new Map([[`${from.x},${from.y}`, []]]);
  const queue = [from];
  while (queue.length > 0) {
    const cell = queue.shift();
    const route = seen.get(`${cell.x},${cell.y}`);
    if (cell.x === to.x && cell.y === to.y) {
      return route;
    }
    for (const [direction, [dx, dy]] of Object.entries(STEP)) {
      const next = { x: cell.x + dx, y: cell.y + dy };
      const key = `${next.x},${next.y}`;
      const inside = next.x >= 0 && next.y >= 0 && next.x < board.width && next.y < board.height;
      if (inside && !walls.has(key) && !seen.has(key)) {
        seen.set(key, [...route, direction]);
        queue.push(next);
      }
    }
  }
  throw new Error(`no route from ${from.x},${from.y} to ${to.x},${to.y}`);
}

function orders(items) {
  if (items.length <= 1) {
    return [items];
  }
  return items.flatMap((item, index) => orders([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]));
}

// The shortest winning route: the best of every order of the treasures, then the exit.
function winningRoute(board) {
  let best = null;
  for (const order of orders(board.treasures)) {
    let route = [];
    let here = board.start;
    for (const stop of [...order, board.exit]) {
      route = [...route, ...pathBetween(board, here, stop)];
      here = stop;
    }
    if (best === null || route.length < best.length) {
      best = route;
    }
  }
  return best;
}

// A way to use up every move without winning: step to an open neighbour of the start and back again.
function wastingRoute(board) {
  const walls = new Set(board.walls.map((cell) => `${cell.x},${cell.y}`));
  const back = { north: 'south', south: 'north', west: 'east', east: 'west' };
  for (const [direction, [dx, dy]] of Object.entries(STEP)) {
    const x = board.start.x + dx;
    const y = board.start.y + dy;
    const open = x >= 0 && y >= 0 && x < board.width && y < board.height && !walls.has(`${x},${y}`);
    if (open) {
      return Array.from({ length: board.initialMoves }, (_unused, index) => (index % 2 === 0 ? direction : back[direction]));
    }
  }
  throw new Error('the start has no open neighbour');
}

async function settle(page, milliseconds = SETTLE_MS) {
  await page.waitForTimeout(milliseconds);
}

async function click(page, selector) {
  await page.click(selector);
  await page.waitForSelector('#busy', { state: 'hidden' });
}

async function newGame(page) {
  await click(page, '#new-game');
  await settle(page);
}

async function storedBoard(page) {
  return page.evaluate(async () => {
    const id = document.querySelector('#session-id').value;
    return (await (await fetch(`/api/sessions/${id}`)).json()).board;
  });
}

async function sail(page, route) {
  for (const direction of route) {
    await click(page, `[data-direction="${direction}"]`);
  }
}

async function takeShot(page, folder, board, shot) {
  await page.screenshot({ path: join(folder, fileNameOf(board, shot)) });
  console.log(`  wrote ${fileNameOf(board, shot)}`);
}

// One board: harbour, voyage, a refused move, a win, a loss on the desktop page; then a phone page and a reduced-motion page.
async function captureBoard(browser, url, boardName, folder) {
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  page.setDefaultTimeout(SLOW_MACHINE_TIMEOUT_MS);
  await page.goto(url);
  await page.waitForSelector('.cell');
  await settle(page);
  await takeShot(page, folder, boardName, 'harbour');

  await newGame(page);
  await takeShot(page, folder, boardName, 'voyage');

  // North from the start is the top edge on every board, so it is refused whatever the walls are.
  await click(page, '[data-direction="north"]');
  await settle(page);
  await takeShot(page, folder, boardName, 'rejection');

  await newGame(page);
  // Each New game on the 7 by 7 page makes a NEW random board, so the route is planned from the board now in play.
  await sail(page, winningRoute(await storedBoard(page)));
  await settle(page, WIN_SETTLE_MS);
  await takeShot(page, folder, boardName, 'won');

  await newGame(page);
  await sail(page, wastingRoute(await storedBoard(page)));
  await settle(page);
  await takeShot(page, folder, boardName, 'lost');
  await context.close();

  for (const [shot, options] of [['mobile', { viewport: MOBILE }], ['reduced-motion', { viewport: DESKTOP, reducedMotion: 'reduce' }]]) {
    const other = await browser.newContext(options);
    const otherPage = await other.newPage();
    otherPage.setDefaultTimeout(SLOW_MACHINE_TIMEOUT_MS);
    await otherPage.goto(url);
    await otherPage.waitForSelector('.cell');
    await newGame(otherPage);
    await takeShot(otherPage, folder, boardName, shot);
    await other.close();
  }
}

async function main() {
  const [first, second] = process.argv.slice(2);
  const folder = process.env.CAPTURE_OUT_DIR ?? fileURLToPath(new URL('../evidence/screenshots/', import.meta.url));
  if (first === '--check-only') {
    return reportMissing(second ?? folder);
  }
  if (first === undefined) {
    console.log('usage: node scripts/capture-evidence.mjs <reference page url> [hint mode]  |  --check-only <folder>');
    return 2;
  }
  mkdirSync(folder, { recursive: true });
  // The reference page keeps its ?boardId=reference; the real game's page is the same address without a query.
  const referenceUrl = first;
  const realUrl = new URL(first);
  realUrl.search = '';
  const browser = await chromium.launch();
  try {
    await captureBoard(browser, referenceUrl, '3x3', folder);
    await captureBoard(browser, realUrl.toString(), '7x7', folder);
  } finally {
    await browser.close();
  }
  return reportMissing(folder);
}

// Imported by the self-test, the file only offers its functions; run from the command line, it does the work.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
