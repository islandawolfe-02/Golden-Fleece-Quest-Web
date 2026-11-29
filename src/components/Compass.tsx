// The four direction buttons, in the supplied DOM order (north, west, east, south), with the supplied data-direction.
import type { Direction } from '../api/sessionApi';

const DIRECTIONS: { direction: Direction; label: string }[] = [
  { direction: 'north', label: 'North' },
  { direction: 'west', label: 'West' },
  { direction: 'east', label: 'East' },
  { direction: 'south', label: 'South' },
];

interface CompassProps {
  /** False before a voyage and after it has ended (the server says when). */
  canMove: boolean;
  isBusy: boolean;
  onMove: (direction: Direction) => void;
}

export function Compass({ canMove, isBusy, onMove }: CompassProps) {
  return (
    <div className="moves" aria-label="Moves">
      {DIRECTIONS.map(({ direction, label }) => (
        <button
          key={direction}
          type="button"
          data-direction={direction}
          disabled={!canMove || isBusy}
          onClick={() => onMove(direction)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
