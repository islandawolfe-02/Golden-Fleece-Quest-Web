// The tilted look is CSS only. It must exist only where motion is welcome; the default and reduced motion stay flat.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const ART_CSS = readFileSync('src/styles/art.css', 'utf8');
const TILT_RULE = /--chart-tilt:\s*perspective/;

describe('the isometric board', () => {
  test('the tilt is set only inside a no-preference motion query, so the default is flat', () => {
    const outside = ART_CSS.split('@media (prefers-reduced-motion: no-preference)')[0] ?? '';

    expect(TILT_RULE.test(ART_CSS)).toBe(true);
    expect(TILT_RULE.test(outside)).toBe(false);
  });

  test('the Argo and the rocks cast a shadow', () => {
    expect(ART_CSS).toMatch(/\.argo-ship[^{]*\{[^}]*drop-shadow/);
    expect(ART_CSS).toMatch(/\.rock-cast\s*\{/);
  });

  test('the old compass rose styles are gone', () => {
    expect(ART_CSS).not.toMatch(/compass-rose|rose-star/);
  });
});
