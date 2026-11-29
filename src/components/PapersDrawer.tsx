// The Ship's papers drawer (owner decision D2): behind the menu button, closed by default on every screen. It is a modal
// dialog: the focus goes in and stays in, Escape and the close button shut it, and the focus returns to the menu button.
// Its content stays in the page while it is closed (it is only inert), so the session id, Load session and the log keep their ids.
import { useRef, type ReactNode } from 'react';
import { useModalFocus } from '../game/useModalFocus';

interface PapersDrawerProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function PapersDrawer({ open, onToggle, onClose, children }: PapersDrawerProps) {
  const toggle = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);
  useModalFocus(open, drawer, onClose, toggle);
  return (
    <>
      <button
        id="papers-toggle"
        ref={toggle}
        type="button"
        className="papers-toggle"
        aria-label="Ship's papers"
        aria-expanded={open}
        aria-controls="papers"
        onClick={onToggle}
      >
        <span aria-hidden="true">☰</span>
      </button>
      {open && <div className="backdrop" aria-hidden="true" onClick={onClose} />}
      <aside id="papers" ref={drawer} className="papers" role="dialog" aria-modal="true" aria-label="Ship's papers" data-open={open} inert={!open}>
        <div className="papers-head">
          <h2>Ship&apos;s papers</h2>
          <button id="papers-close" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}
