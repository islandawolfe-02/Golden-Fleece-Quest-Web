// The ship's log: the one ruled, numbered list, because it really is a sequence (plan 3.5, design section 5). It is
// display history saved in this browser, never game state. It is not a live region: the polite status line says the
// same words when a move is accepted, and the alert carries a rejection.
import type { ShipLogEntry } from '../game/shipLog';

interface ShipsLogProps {
  entries: ShipLogEntry[];
  /** Shown as the last line after a saved voyage was opened again. */
  resumedDay: number | null;
}

export function ShipsLog({ entries, resumedDay }: ShipsLogProps) {
  return (
    <section className="ships-log" aria-label="Ship's log">
      <h2>Ship&apos;s log</h2>
      {entries.length === 0 ? (
        <p className="log-empty">Nothing logged yet.</p>
      ) : (
        <ol role="list">
          {entries.map((entry, index) => (
            <li key={index}>
              Day {entry.day}: {entry.text}
              {entry.requestId === null ? '' : ` ref ${entry.requestId}`}
            </li>
          ))}
        </ol>
      )}
      {resumedDay === null ? null : <p className="log-resumed">Voyage resumed at day {resumedDay}</p>}
    </section>
  );
}
