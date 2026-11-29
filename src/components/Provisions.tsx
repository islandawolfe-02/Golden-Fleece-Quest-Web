// The days of provisions left: the server's movesRemaining, shown as a sentence (the number itself is in the readouts).
interface ProvisionsProps {
  movesRemaining: number;
}

export function Provisions({ movesRemaining }: ProvisionsProps) {
  return <p className="provisions">{movesRemaining} days of provisions</p>;
}
