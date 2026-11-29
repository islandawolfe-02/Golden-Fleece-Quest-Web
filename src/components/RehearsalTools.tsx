// "Fail next save": makes the next move fail after the server has saved it (needs TRAINING_FAILURES=1 on the server).
interface RehearsalToolsProps {
  failNext: boolean;
  onChange: (failNext: boolean) => void;
}

export function RehearsalTools({ failNext, onChange }: RehearsalToolsProps) {
  return (
    <details>
      <summary>Rehearsal tools</summary>
      <label className="fail">
        <input id="fail-next" type="checkbox" checked={failNext} onChange={(event) => onChange(event.target.checked)} />{' '}
        Fail next save (needs TRAINING_FAILURES=1)
      </label>
    </details>
  );
}
