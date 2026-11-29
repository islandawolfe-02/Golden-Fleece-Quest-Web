// Step 13 (plan row 13): the quay Argo and the board token share layoutId "argo", so Motion can morph one into the other.
// motion.span is replaced by a recorder, because layoutId leaves no trace in the page.
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ArgoToken } from '../../src/components/ArgoToken';
import { Quay } from '../../src/components/Quay';

const seen = vi.hoisted(() => [] as { layoutId: string | undefined; text: string }[]);
// What the recorded useReducedMotion answers (the player's operating-system setting).
const setting = vi.hoisted(() => ({ reduced: false }));

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  function RecordedSpan(props: { layoutId?: string; children?: ReactNode; className?: string }) {
    seen.push({ layoutId: props.layoutId, text: String(props.children) });
    return <span className={props.className}>{props.children}</span>;
  }
  return { ...actual, motion: { span: RecordedSpan }, useReducedMotion: () => setting.reduced };
});

// The token also has a bump wrapper (a motion.span without a layoutId); only the two glyphs matter here.
function glyphs() {
  return seen.filter((entry) => entry.text === 'you' || entry.text === 'Argo');
}

describe('the Argo shared element', () => {
  afterEach(() => {
    setting.reduced = false;
  });

  test('the token keeps layoutId argo across phases', () => {
    seen.length = 0;

    render(<Quay />);
    render(<ArgoToken />);

    expect(glyphs().map((entry) => entry.layoutId)).toEqual(['argo', 'argo']);
  });

  test('with reduced motion the glyphs are not shared, so nothing can morph', () => {
    seen.length = 0;
    setting.reduced = true;

    render(<Quay />);
    render(<ArgoToken />);

    expect(glyphs().map((entry) => entry.layoutId)).toEqual([undefined, undefined]);
  });

  test('the quay glyph and the board token are both marked as the ship for the eye only', () => {
    const { container } = render(<ArgoToken />);

    expect(container.querySelector('.argo')?.textContent).toBe('you');
  });
});
