// The four direction buttons, in the supplied DOM order (north, west, east, south), with the supplied data-direction.
// A button that cannot be used is aria-disabled, not disabled: a disabled button drops keyboard focus to the page body.
// The arrow keys press the same buttons' action (useArrowKeys); the cells of the chart are not focusable (plan 4.5).
import { useEffect, useRef } from 'react';
import type { Direction } from '../api/sessionApi';
import { ARROW_KEY_FOR, useArrowKeys } from '../game/useArrowKeys';

const DIRECTIONS: { direction: Direction; label: string }[] = [
  { direction: 'north', label: 'North' },
  { direction: 'west', label: 'West' },
  { direction: 'east', label: 'East' },
  { direction: 'south', label: 'South' },
];

interface CompassProps {
  /** False before a voyage and after it has ended (the server says when). */
  canMove: boolean;
  isBusy: boolean;
  /** Goes up each time a voyage is opened: focus moves to the compass, so the keyboard player can sail at once. */
  focusTick: number;
  onMove: (direction: Direction) => void;
}

export function Compass({ canMove, isBusy, focusTick, onMove }: CompassProps) {
  const isUnavailable = !canMove || isBusy;
  const firstButton = useRef<HTMLButtonElement>(null);
  useArrowKeys(!isUnavailable, onMove);
  useEffect(() => {
    if (focusTick > 0) {
      firstButton.current?.focus();
    }
  }, [focusTick]);
  return (
    <div className="moves helm card" role="group" aria-label="Moves">
      {DIRECTIONS.map(({ direction, label }, index) => (
        <button
          key={direction}
          ref={index === 0 ? firstButton : undefined}
          type="button"
          data-direction={direction}
          aria-disabled={isUnavailable}
          aria-keyshortcuts={ARROW_KEY_FOR[direction]}
          onClick={() => {
            if (!isUnavailable) {
              onMove(direction);
            }
          }}
        >
          {label}
        </button>
      ))}
      <p className="keys-hint">Arrow keys sail.</p>
    </div>
  );
}
