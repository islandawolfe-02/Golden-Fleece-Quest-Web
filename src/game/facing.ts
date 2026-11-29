// Which way the Argo faces and how often it has rowed. Display only: the server decides every move.
import { useState } from 'react';
import type { Position } from '../api/types';

export type Facing = 'north' | 'south' | 'east' | 'west';

/** The heading after the Argo went from `from` to `to`. North is y minus one and east is x plus one (the board's rule). */
export function facingAfter(from: Position, to: Position, current: Facing): Facing {
  if (to.x > from.x) {
    return 'east';
  }
  if (to.x < from.x) {
    return 'west';
  }
  if (to.y > from.y) {
    return 'south';
  }
  return to.y < from.y ? 'north' : current;
}

interface Track {
  voyageKey: string;
  position: Position | null;
  facing: Facing;
  /** How many moves the Argo has made on this page since the voyage opened: the oars row once for each. */
  strokes: number;
}

function differs(a: Position, b: Position): boolean {
  return a.x !== b.x || a.y !== b.y;
}

const FRESH = { facing: 'east', strokes: 0 } as const;

/** The facing and stroke count for the position the server confirmed. A different voyage starts again, facing east and still. */
export function useFacing(position: Position | null, voyageKey: string): { facing: Facing; strokes: number } {
  const [track, setTrack] = useState<Track>({ voyageKey, position, ...FRESH });
  // Setting state while rendering is the documented way to follow a changing input without an effect.
  if (track.voyageKey !== voyageKey) {
    setTrack({ voyageKey, position, ...FRESH });
    return FRESH;
  }
  if (position !== null && track.position !== null && differs(position, track.position)) {
    const next = { ...track, position, facing: facingAfter(track.position, position, track.facing), strokes: track.strokes + 1 };
    setTrack(next);
    return next;
  }
  return track;
}
