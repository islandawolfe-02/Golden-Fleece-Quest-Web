// One polite status line that says what just happened ("Moved east to (1,0). 5 moves left."). It is a NEW element:
// the supplied data-fields keep only their machine values. Stays mounted so a screen reader hears the text change.
export function MoveStatus({ text }: { text: string }) {
  return (
    <p id="move-status" className={text === '' ? 'sr-empty' : 'status-line'} role="status">
      {text}
    </p>
  );
}
