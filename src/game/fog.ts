// Fog of war (owner decision D5). Display only: the server never hears about it and still decides every move. Squares
// the Argo has not been near are covered by mist. The squares it has stood on are saved per session in localStorage,
// which anyone can edit, so a saved value is checked before it is used (the same rule as the ship's log).
import { useEffect, useMemo, useState } from 'react';
import type { Board, Position } from '../api/types';
import { readStored, removeStored, writeStored } from './storage';

/** One saved key per session id, so a different session never sees another's fog. */
const VISITED_KEY_PREFIX = 'golden-fleece.visited.';

/** Far above any board (7 by 7 is 49 squares) and far below the browser's storage limit. */
export const MAXIMUM_VISITED = 100;
/** A coordinate is a small whole number; the biggest board is 7 wide. This is far above it and keeps a bad value small. */
const MAXIMUM_COORDINATE = 99;

export function visitedKey(sessionId: string): string {
  return `${VISITED_KEY_PREFIX}${sessionId}`;
}

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAXIMUM_COORDINATE;
}

function isPosition(value: unknown): value is Position {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return isCoordinate(candidate.x) && isCoordinate(candidate.y);
}

/** The saved squares for a session. Anything unreadable, or not a short list of squares, gives an empty list. */
export function loadVisited(sessionId: string): Position[] {
  const saved = readStored(visitedKey(sessionId));
  if (saved === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length <= MAXIMUM_VISITED && parsed.every(isPosition) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVisited(sessionId: string, visited: Position[]): void {
  writeStored(visitedKey(sessionId), JSON.stringify(visited));
}

/** Called when Play or Reset starts a new voyage: the old session's saved fog goes (the server still holds that session). */
export function forgetVisited(sessionId: string): void {
  removeStored(visitedKey(sessionId));
}

const NEIGHBOURHOOD = [-1, 0, 1];

/** "x,y" for a square, the form the chart looks squares up by. */
export function placeKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** The squares on the board within one step (sideways, up, down and diagonally) of a place, the place itself included. */
function nearby(board: Board, place: Position): string[] {
  const squares: string[] = [];
  for (const dx of NEIGHBOURHOOD) {
    for (const dy of NEIGHBOURHOOD) {
      const x = place.x + dx;
      const y = place.y + dy;
      if (x >= 0 && y >= 0 && x < board.width && y < board.height) {
        squares.push(placeKey(x, y));
      }
    }
  }
  return squares;
}

/** Every square near the squares stood on and near where the Argo is now, and Iolcus (always in sight). */
export function revealedFrom(board: Board, visited: Position[], current: Position | null): Set<string> {
  const seen = new Set<string>([placeKey(board.exit.x, board.exit.y)]);
  const stood = current === null ? visited : [...visited, current];
  for (const place of stood) {
    for (const square of nearby(board, place)) {
      seen.add(square);
    }
  }
  return seen;
}

/** The list with this place added, or the same list when it is already there (or there is no place yet). */
function withPlace(visited: Position[], place: Position | null): Position[] {
  if (place === null || visited.some((seen) => seen.x === place.x && seen.y === place.y)) {
    return visited;
  }
  return [...visited, place];
}

interface Stored {
  sessionId: string;
  visited: Position[];
}

/** The squares the Argo has stood on in this session, saved as it sails. A different session starts from its own saved value. */
export function useVisited(sessionId: string, position: Position | null): Position[] {
  const [stored, setStored] = useState<Stored>({ sessionId: '', visited: [] });
  // Setting state while rendering is the documented way to follow a changing input without an effect.
  const base = stored.sessionId === sessionId ? stored.visited : loadVisited(sessionId);
  const visited = useMemo(() => withPlace(base, position), [base, position]);
  if (stored.sessionId !== sessionId || visited !== stored.visited) {
    setStored({ sessionId, visited });
  }
  useEffect(() => {
    if (sessionId !== '') {
      saveVisited(sessionId, visited);
    }
  }, [sessionId, visited]);
  return visited;
}
