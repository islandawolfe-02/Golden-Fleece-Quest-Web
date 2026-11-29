// Reset (owner decision D4): a new voyage on a new board. While a voyage is still being played it asks first (D13); the
// question is a modal dialog with the focus trapped: Escape means Keep sailing, and the focus returns to Reset.
import { useRef } from 'react';
import { useModalFocus } from '../game/useModalFocus';

interface ResetVoyageProps {
  isBusy: boolean;
  /** True while the question is on screen. */
  asking: boolean;
  onReset: () => void;
  onAbandon: () => void;
  onKeepSailing: () => void;
}

export function ResetVoyage({ isBusy, asking, onReset, onAbandon, onKeepSailing }: ResetVoyageProps) {
  const resetButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  useModalFocus(asking, dialog, onKeepSailing, resetButton, keepButton);
  return (
    <>
      <button id="reset-voyage" ref={resetButton} type="button" aria-disabled={isBusy} onClick={onReset}>
        Reset
      </button>
      {asking && (
        <>
          <div className="backdrop" aria-hidden="true" onClick={onKeepSailing} />
          <div id="reset-confirm" ref={dialog} className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="reset-question">
            <p id="reset-question">Abandon this voyage and set out on a new one?</p>
            <div className="confirm-buttons">
              <button id="reset-abandon" type="button" onClick={onAbandon}>
                Abandon
              </button>
              <button id="reset-keep" ref={keepButton} type="button" onClick={onKeepSailing}>
                Keep sailing
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
