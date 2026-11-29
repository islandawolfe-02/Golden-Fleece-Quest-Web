// Step 15 pre-fix: the parent's review of steps 12 and 13 and the real-page findings of the first 7 by 7 run.
// Expected values are literals: the rock offsets are worked out by hand from the chart width, the rest are attributes.
import { render, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Board, GameState } from '../../src/api/types';
import { Treasures } from '../../src/components/Treasures';
import { PhaseTransition } from '../../src/motion/PhaseTransition';
import { rockSlideOf } from '../../src/motion/rocks';
import { HarbourPanel } from '../../src/panels/HarbourPanel';
import { LostPanel } from '../../src/panels/LostPanel';
import { VoyagePanel } from '../../src/panels/VoyagePanel';
import { WonPanel } from '../../src/panels/WonPanel';
import { REFERENCE_SESSION_JSON } from '../support/sessions';

const themeCss = readFileSync('src/styles/theme.css', 'utf8');
const BOARD = (JSON.parse(REFERENCE_SESSION_JSON) as { board: Board }).board;
const STATE: GameState = { position: { x: 0, y: 0 }, movesRemaining: 6, score: 0, collected: [], status: 'playing' };

describe('the rocks never start outside the chart', () => {
  test('a rock slides in from the nearer side edge, by whole columns, so it never leaves the chart', () => {
    // 7 columns: x 0 to 2 are the left half (a rock at x 2 starts at column 0, 2 columns to its left).
    expect(rockSlideOf(2, 7, 0).fromX).toBe('-200%');
    expect(rockSlideOf(0, 7, 0).fromX).toBe('0%');
    // x 3 to 6 are the right half; the edge column is 6, so x 5 starts 1 column to its right and x 3 starts 3 columns away.
    expect(rockSlideOf(5, 7, 0).fromX).toBe('100%');
    expect(rockSlideOf(3, 7, 0).fromX).toBe('300%');
  });
});

describe('lists keep their meaning', () => {
  test('the treasure list says role list, because Tailwind removes the bullets and Safari then drops the list', () => {
    const { container } = render(<Treasures treasures={BOARD.treasures} collected={[]} />);

    expect(container.querySelector('ul')?.getAttribute('role')).toBe('list');
  });
});

describe('the panel that is leaving', () => {
  test('is inert and hidden from screen readers while it exits, and the new panel is neither', async () => {
    const { rerender, getByText } = render(
      <PhaseTransition phase="harbour">
        <p>Old panel</p>
      </PhaseTransition>,
    );

    rerender(
      <PhaseTransition phase="voyage">
        <p>New panel</p>
      </PhaseTransition>,
    );

    const leaving = getByText('Old panel').closest('[inert]');
    expect(leaving).not.toBeNull();
    expect(leaving?.getAttribute('aria-hidden')).toBe('true');
    await waitFor(() => expect(getByText('New panel')).not.toBeNull(), { timeout: 3000 });
    expect(getByText('New panel').closest('[inert]')).toBeNull();
    expect(getByText('New panel').closest('[aria-hidden="true"]')).toBeNull();
  });

  test('no live region sits in any phase panel, so nothing inside the animated wrapper is announced twice', () => {
    const panels = [
      <HarbourPanel key="harbour" />,
      <VoyagePanel key="voyage" board={BOARD} state={STATE} />,
      <WonPanel key="won" board={BOARD} state={{ ...STATE, status: 'won', score: 10 }} />,
      <LostPanel key="lost" state={{ ...STATE, status: 'lost' }} />,
    ];

    for (const panel of panels) {
      const { container, unmount } = render(panel);
      expect(container.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(0);
      unmount();
    }
  });
});

describe('the style sheet', () => {
  test('the rehearsal tools summary keeps a visible open and closed sign (a list item, not flex)', () => {
    const summaryRule = /summary\s*\{[^}]*\}/.exec(themeCss)?.[0] ?? '';

    expect(summaryRule).toContain('display: list-item');
    expect(summaryRule).not.toContain('display: flex');
  });

  test('the chart cell leaves room for a classic scrollbar: 4.5rem is taken off 100vw', () => {
    expect(themeCss).toContain('--cell-size: clamp(2.25rem, calc((100vw - 4.5rem) / 7), 4.5rem);');
  });
});
