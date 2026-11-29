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
  { name: 'foam text on wine-dark', front: PALETTE.seaFoam, back: PALETTE.wineDark, target: TEXT_TARGET },
  { name: 'foam text on deep tide', front: PALETTE.seaFoam, back: PALETTE.deepTide, target: TEXT_TARGET },
  { name: 'gold on wine-dark', front: PALETTE.fleeceGold, back: PALETTE.wineDark, target: TEXT_TARGET },
  { name: 'gold on deep tide', front: PALETTE.fleeceGold, back: PALETTE.deepTide, target: TEXT_TARGET },
  { name: 'wine-dark text on gold buttons', front: PALETTE.wineDark, back: PALETTE.fleeceGold, target: TEXT_TARGET },
  { name: 'storm signal on wine-dark', front: PALETTE.stormSignal, back: PALETTE.wineDark, target: TEXT_TARGET },
  { name: 'storm signal on deep tide', front: PALETTE.stormSignal, back: PALETTE.deepTide, target: TEXT_TARGET },
  { name: 'rock slate on deep tide', front: PALETTE.rockSlate, back: PALETTE.deepTide, target: UI_TARGET },
  { name: 'rock slate on wine-dark', front: PALETTE.rockSlate, back: PALETTE.wineDark, target: UI_TARGET },
  // The rock icon is dark on the slate fill: foam on #8E8A9E is only 2.9:1 (first GREEN run), dark on it is 4.9:1.
  { name: 'wine-dark icon on rock slate', front: PALETTE.wineDark, back: PALETTE.rockSlate, target: UI_TARGET },
  { name: 'gold focus ring on wine-dark', front: PALETTE.fleeceGold, back: PALETTE.wineDark, target: UI_TARGET },
];

describe('contrastRatio', () => {
  test('white on black is 21', () => {
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
  });

  test('foam on wine-dark is 14.56, the design direction figure', () => {
    expect(contrastRatio('#EEF2EC', '#26183A')).toBeCloseTo(14.56, 1);
  });

  test('a colour on itself is 1', () => {
    expect(contrastRatio('#26183A', '#26183A')).toBeCloseTo(1, 5);
  });
});

describe('the palette', () => {
  test('uses the six hex values of the design direction', () => {
    expect(PALETTE).toEqual({
      wineDark: '#26183A',
      deepTide: '#3A2756',
      fleeceGold: '#E6B530',
      seaFoam: '#EEF2EC',
      rockSlate: '#8E8A9E',
      stormSignal: '#F07A6A',
    });
  });

  test.each(PAIRS)('token pairs meet contrast targets: $name', ({ front, back, target }) => {
    expect(contrastRatio(front, back)).toBeGreaterThanOrEqual(target);
  });

  test('tokens.css declares the same six hex values as tokens.ts', () => {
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

  test('the focus ring is a 3 px gold outline plus a 2 px wine-dark inner ring', () => {
    const css = themeCss;

    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*3px solid var\(--color-fleece-gold\)/);
    expect(css).toMatch(/:focus-visible\s*{[^}]*box-shadow:\s*0 0 0 2px var\(--color-wine-dark\)/);
  });

  test('buttons and the session box are at least 44 px high and wide', () => {
    const css = themeCss;

    expect(css).toMatch(/--touch-target:\s*2\.75rem/);
    expect(css).toMatch(/min-height:\s*var\(--touch-target\)/);
    expect(css).toMatch(/min-width:\s*var\(--touch-target\)/);
  });
});
