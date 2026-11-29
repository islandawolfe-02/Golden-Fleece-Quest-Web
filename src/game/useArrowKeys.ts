// The arrow keys sail: one key press is one click on the matching compass button, nothing more.
import { useEffect } from 'react';
import type { Direction } from '../api/sessionApi';

export const ARROW_KEY_FOR: Record<Direction, string> = {
  north: 'ArrowUp',
  west: 'ArrowLeft',
  east: 'ArrowRight',
  south: 'ArrowDown',
};

const DIRECTION_FOR_KEY: Record<string, Direction> = {
  ArrowUp: 'north',
  ArrowLeft: 'west',
  ArrowRight: 'east',
  ArrowDown: 'south',
};

// Where an arrow key belongs to the page element (moving the caret, choosing an option), not to the ship.
const TYPING_TARGETS = 'input, textarea, select, [contenteditable]';

/** Alt+Left is the browser's Back; Ctrl, Meta and Shift with an arrow belong to the browser or to text selection. */
function hasShortcutModifier(event: KeyboardEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

/** The direction this key press means, or null when it is not ours (another key, a shortcut, or typing). */
function directionOfKey(event: KeyboardEvent): Direction | null {
  if (hasShortcutModifier(event) || event.defaultPrevented) {
    return null;
  }
  if (event.target instanceof Element && event.target.closest(TYPING_TARGETS) !== null) {
    return null;
  }
  return DIRECTION_FOR_KEY[event.key] ?? null;
}

/** Listens for arrow keys on the whole page. `canMove` is false before a voyage, after it, while busy or waiting. */
export function useArrowKeys(canMove: boolean, onMove: (direction: Direction) => void): void {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const direction = directionOfKey(event);
      // The page scrolls with the arrow keys, so only a key that really sails is taken from it.
      if (direction !== null && canMove) {
        event.preventDefault();
        // A held key sends repeat events: one press is one move, or one long press could spend the whole budget.
        if (!event.repeat) {
          onMove(direction);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canMove, onMove]);
}
