// "Try again" re-sends the SAME move with the SAME Idempotency-Key, so the server replays it if it was already saved.
// It shows only when the result of the move is unknown. aria-disabled (not disabled) keeps keyboard focus on it.
interface TryAgainProps {
  /** The last move's result is unknown (a lost answer, a failed save or an unavailable store). */
  visible: boolean;
  /** A wait or another request is running. */
  locked: boolean;
  onTryAgain: () => void;
}

export function TryAgain({ visible, locked, onTryAgain }: TryAgainProps) {
  if (!visible) {
    return null;
  }
  return (
    <button
      id="try-again"
      type="button"
      aria-disabled={locked}
      onClick={() => {
        if (!locked) {
          onTryAgain();
        }
      }}
    >
      Try again
    </button>
  );
}
