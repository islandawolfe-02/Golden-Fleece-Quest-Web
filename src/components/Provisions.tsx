// The days of provisions left: the server's movesRemaining, shown as a sentence (the one place the number is shown).
interface ProvisionsProps {
  movesRemaining: number;
}

export function Provisions({ movesRemaining }: ProvisionsProps) {
  // The keyed number is a new element on every change, so its fade-in plays each time (and not at all for reduced motion, in CSS).
  return (
    <p className="provisions boxed">
      <span key={movesRemaining} className="provisions-count">{movesRemaining}</span> days of provisions
    </p>
  );
}
