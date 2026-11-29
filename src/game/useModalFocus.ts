// What a modal dialog needs for the keyboard (WCAG 2.2): focus goes in when it opens, Tab stays inside it, Escape
// closes it, and focus goes back to the control that opened it.
import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = 'button:not([aria-disabled="true"]), input, summary, [href], [tabindex]:not([tabindex="-1"])';

/** The controls inside the dialog that a person can reach with Tab, in page order. */
function focusableIn(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
}

/** Tab on the last control goes to the first, and Shift+Tab on the first goes to the last. */
function keepTabInside(event: KeyboardEvent, dialog: HTMLElement): void {
  const controls = focusableIn(dialog);
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (first === undefined || last === undefined) {
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Call with `active` true while the dialog is open. `initialFocus` picks the control that gets the focus first
 * (the first control when it is not given). `returnTo` gets the focus back when the dialog closes.
 */
export function useModalFocus(
  active: boolean,
  dialog: RefObject<HTMLElement | null>,
  onClose: () => void,
  returnTo: RefObject<HTMLElement | null>,
  initialFocus?: RefObject<HTMLElement | null>,
): void {
  // The newest onClose without re-running the effect (a re-run would move the focus again).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const dialogElement = dialog.current;
    const returnElement = returnTo.current; // read now: the ref may point elsewhere when the cleanup runs
    if (!active || dialogElement === null) {
      return;
    }
    (initialFocus?.current ?? focusableIn(dialogElement)[0])?.focus();
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      } else if (event.key === 'Tab' && dialogElement !== null) {
        keepTabInside(event, dialogElement);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      returnElement?.focus();
    };
  }, [active, dialog, initialFocus, returnTo]);
}
