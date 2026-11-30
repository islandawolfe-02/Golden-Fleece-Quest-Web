// Step 12 (plan row 12): the colour tokens meet the contrast targets, and the style files stay on our own origin.
// The pairs and the targets are the design direction's (frontend-design-direction.md section 2), written out here.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { PALETTE, contrastRatio } from '../../src/styles/tokens';

// Vitest runs from the repo root, so these paths are relative to it.
const fontsCss = readFileSync('src/styles/fonts.css', 'utf8');
const themeCss = readFileSync('src/styles/theme.css', 'utf8');
const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');

// WCAG 2.2 AA: 4.5 for text, 3 for the parts of the interface (cell fills, borders, icons).
const TEXT_TARGET = 4.5;
const UI_TARGET = 3;

const PAIRS: { name: string; front: string; back: string; target: number }[] = [
  { name: 'foam text on night navy', front: PALETTE.seaFoam, back: PALETTE.nightNavy, target: TEXT_TARGET },
  { name: 'foam text on deep water', front: PALETTE.seaFoam, back: PALETTE.deepWater, target: TEXT_TARGET },
  { name: 'foam text on the sea cells', front: PALETTE.seaFoam, back: PALETTE.seaBlue, target: TEXT_TARGET },
  { name: 'gold on night navy', front: PALETTE.fleeceGold, back: PALETTE.nightNavy, target: TEXT_TARGET },
  { name: 'gold on deep water', front: PALETTE.fleeceGold, back: PALETTE.deepWater, target: TEXT_TARGET },
  { name: 'gold treasure on the sea cells', front: PALETTE.fleeceGold, back: PALETTE.seaBlue, target: UI_TARGET },
  { name: 'night navy text on gold buttons', front: PALETTE.nightNavy, back: PALETTE.fleeceGold, target: TEXT_TARGET },
  { name: 'storm signal on night navy', front: PALETTE.stormSignal, back: PALETTE.nightNavy, target: TEXT_TARGET },
  { name: 'storm signal on deep water', front: PALETTE.stormSignal, back: PALETTE.deepWater, target: TEXT_TARGET },
  { name: 'rock stone against the sea cells', front: PALETTE.rockStone, back: PALETTE.seaBlue, target: UI_TARGET },
  { name: 'rock stone on deep water', front: PALETTE.rockStone, back: PALETTE.deepWater, target: UI_TARGET },
  { name: 'rock stone on night navy', front: PALETTE.rockStone, back: PALETTE.nightNavy, target: UI_TARGET },
  { name: 'mist against the sea cells', front: PALETTE.mist, back: PALETTE.seaBlue, target: UI_TARGET },
  { name: 'night navy icon on rock stone', front: PALETTE.nightNavy, back: PALETTE.rockStone, target: UI_TARGET },
  { name: 'gold focus ring on night navy', front: PALETTE.fleeceGold, back: PALETTE.nightNavy, target: UI_TARGET },
  { name: 'gold focus ring on the sea cells', front: PALETTE.fleeceGold, back: PALETTE.seaBlue, target: UI_TARGET },
];

describe('contrastRatio', () => {
  test('white on black is 21', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });

  test('foam on night navy is 15.22', () => {
    expect(contrastRatio('#EEF2EC', '#0B1B33')).toBeCloseTo(15.22, 1);
  });

  test('a colour on itself is 1', () => {
    expect(contrastRatio('#0B1B33', '#0B1B33')).toBeCloseTo(1, 5);
  });
});

describe('the palette', () => {
  test('uses the Deep Aegean hex values', () => {
    expect(PALETTE).toEqual({
      nightNavy: '#0B1B33',
      deepWater: '#0F3156',
      seaBlue: '#1F5F8B',
      fleeceGold: '#E6B530',
      seaFoam: '#EEF2EC',
      rockStone: '#C9C3B2',
      mist: '#A9BCCB',
      stormSignal: '#F07A6A',
    });
  });

  test.each(PAIRS)('token pairs meet contrast targets: $name', ({ front, back, target }) => {
    expect(contrastRatio(front, back)).toBeGreaterThanOrEqual(target);
  });

  test('tokens.css declares the same hex values as tokens.ts', () => {
    const css = tokensCss.toUpperCase();

    for (const hex of Object.values(PALETTE)) {
      expect(css, hex).toContain(hex.toUpperCase());
    }
  });
});

describe('style files', () => {
  test('fonts are loaded from our own origin: no url() points at another host', () => {
    const files = { 'fonts.css': fontsCss, 'tokens.css': tokensCss, 'theme.css': themeCss };

    for (const [name, css] of Object.entries(files)) {
      expect(css, name).not.toMatch(/url\(\s*['"]?(https?:)?\/\//i);
    }
  });

  test('the focus ring is a 3 px gold outline plus a 2 px night-navy inner ring', () => {
    const css = themeCss;

    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px solid var\(--color-fleece-gold\)/);
    expect(css).toMatch(/:focus-visible\s*{[^}]*box-shadow:\s*0 0 0 2px var\(--color-night-navy\)/);
  });

  test('buttons and the session box are at least 44 px high and wide', () => {
    const css = themeCss;

    expect(css).toMatch(/--touch-target:\s*2\.75rem/);
    expect(css).toMatch(/min-height:\s*var\(--touch-target\)/);
    expect(css).toMatch(/min-width:\s*var\(--touch-target\)/);
  });
});
