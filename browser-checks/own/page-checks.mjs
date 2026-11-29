// Our own browser checks (Chromium via the supplied, pinned Playwright). Not the supplied checker.
//   node browser-checks/own/page-checks.mjs <page url> <hint mode>        (run by tests/e2e/run-checker-composed.sh)
// Step 12: layout from 320 px wide, 44 px touch targets, the focus ring, the rock icon, nothing failed to load.
// Step 13: with reduced motion emulated nothing is ever transformed and the chart is visible within 300 ms;
// with full motion the same sampler sees the chart unfold (the control, so the check can really see motion).
// Screenshots go to evidence/screenshots/. Exit code: 0 all passed, 1 a check failed.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Playwright is installed only for the supplied checker; borrow that copy instead of installing a second one.
const require = createRequire(new URL('../supplied/package.json', import.meta.url));
const { chromium } = require('playwright');

const [base] = process.argv.slice(2);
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
let failures = 0;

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
      function onFrame() {
        const elapsed = performance.now() - start;
        for (const element of document.querySelectorAll('.chart-frame, .argo')) {
          transforms.add(getComputedStyle(element).transform);
        }
        const frame = document.querySelector('.chart-frame');
        const isNewChart = frame !== null && frame.querySelector('.cell.wall') !== null;
        if (visibleAt === null && isNewChart && getComputedStyle(frame).opacity === '1') visibleAt = elapsed;
        if (elapsed < sampleMs) requestAnimationFrame(onFrame);
        else resolve({ transforms: [...transforms], visibleAt });
      }
      requestAnimationFrame(onFrame);
    });
  }, SAMPLE_MS);
  await page.click('#new-game');
  return page.evaluate(() => window.__motionSamples);
}

mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, size] of [['320', NARROW], ['1280', WIDE]]) {
    const context = await browser.newContext({ viewport: size });
    const page = await context.newPage();
    const badResponses = [];
    page.on('response', (response) => {
      if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
    });
    const consoleErrors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });

    await page.goto(base);
    await page.waitForSelector('.cell');
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(!(await sideways()), `${name} px wide: the harbour has no sideways scroll`);
    await page.screenshot({ path: `${SHOTS}step-12-${name}-harbour.png` });

    await page.click('#new-game');
    await page.waitForSelector('#busy', { state: 'hidden' });
    await page.waitForSelector('.cell.wall');
    check(!(await sideways()), `${name} px wide: the voyage has no sideways scroll`);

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
    check(small.length === 0, `${name} px wide: every control is at least 44 x 44 (${small.join('; ') || 'none smaller'})`);

    const rock = await page.evaluate(() => {
      const cell = document.querySelector('.cell.wall');
      return { text: cell.textContent, icon: getComputedStyle(cell, '::after').content };
    });
    check(rock.text === '' && rock.icon.includes('▲'), `${name} px wide: the rock cell has its icon drawn by CSS (text stays empty)`);

    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement);
      return { width: style.outlineWidth, color: style.outlineColor, shadow: style.boxShadow };
    });
    check(ring.width === '3px' && ring.color === GOLD, `${name} px wide: the focus ring is a 3 px gold outline (${ring.width} ${ring.color})`);
    check(ring.shadow.includes(WINE_DARK) && ring.shadow.includes('2px'), `${name} px wide: the focus ring has a 2 px wine-dark inner ring`);
    await page.screenshot({ path: `${SHOTS}step-12-${name}-voyage.png` });

    check(badResponses.length === 0, `${name} px wide: nothing failed to load (${badResponses.join('; ') || 'no 4xx or 5xx'})`);
    check(consoleErrors.length === 0, `${name} px wide: no console errors (${consoleErrors.join('; ') || 'none'})`);
    await context.close();
  }
  for (const reducedMotion of ['reduce', 'no-preference']) {
    const context = await browser.newContext({ viewport: WIDE, reducedMotion });
    const page = await context.newPage();
    await page.goto(base);
    await page.waitForSelector('.cell');
    const { transforms, visibleAt } = await sampleNewVoyage(page);
    const panelLeft = await page.waitForSelector('.panel-harbour', { state: 'detached', timeout: PANEL_LEAVES_WITHIN_MS }).then(() => true, () => false);
    check(panelLeft, `${reducedMotion}: the harbour panel finishes its exit and leaves (within ${PANEL_LEAVES_WITHIN_MS} ms)`);
    check((await page.locator('.panel-voyage').count()) === 1, `${reducedMotion}: the voyage panel enters after it`);
    const moved = transforms.filter((transform) => transform !== 'none');
    if (reducedMotion === 'reduce') {
      check(moved.length === 0, `reduced motion: no transform ever runs on the chart or the Argo (${moved.join("; ") || "none"})`);
      check(visibleAt !== null && visibleAt <= VISIBLE_WITHIN_MS, `reduced motion: the chart is fully visible within 300 ms (at ${Math.round(visibleAt)} ms)`);
    } else {
      check(moved.length > 0, `full motion (control): the sampler sees the chart unfold (${moved.length} transforms seen: ${moved.slice(0, 2).join("; ")})`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(failures === 0 ? 'PASS page checks' : `FAILED ${failures} page checks`);
process.exit(failures === 0 ? 0 : 1);
