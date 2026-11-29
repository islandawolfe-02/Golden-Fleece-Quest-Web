// "Fail next save": makes the next move fail after the server has saved it (needs TRAINING_FAILURES=1 on the server).
// It sits in the Ship's papers drawer, shown plainly: a closed disclosure inside a dialog would hide a control the
// focus trap still counts.
interface RehearsalToolsProps {
  failNext: boolean;
  onChange: (failNext: boolean) => void;
}

export function RehearsalTools({ failNext, onChange }: RehearsalToolsProps) {
  return (
    <section className="rehearsal" aria-label="Rehearsal tools">
      <h3>Rehearsal tools</h3>
      <label className="fail">
        <input id="fail-next" type="checkbox" checked={failNext} onChange={(event) => onChange(event.target.checked)} />{' '}
        Fail next save (needs TRAINING_FAILURES=1)
      </label>
    </section>
  );
}
